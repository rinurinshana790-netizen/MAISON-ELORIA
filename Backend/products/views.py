
from rest_framework import generics, status, serializers
from rest_framework.filters import SearchFilter, OrderingFilter
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView
from rest_framework.response import Response
from accounts.models import Address, UserProfile
from accounts.permissions import IsAdminUser
from .models import (
    Product, ProductVariant, Order, OrderItem, Category,
    ProductImage, Coupon, ProductReview, Offer,
    Wallet, WalletTransaction
)
from .pagination import ProductPagination
from .serializers import (
    ProductSerializer,
    OrderSerializer,
    CategorySerializer,
    AdminProductSerializer,
    AdminOrderSerializer,
    ProductReviewSerializer,
    OfferSerializer
)
from rest_framework.parsers import MultiPartParser, FormParser
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from io import BytesIO
from decimal import Decimal
import razorpay
from django.conf import settings
import uuid
from django.utils import timezone
import csv

from django.contrib.auth import get_user_model
from django.db.models import Count, Sum, Q, F
from django.db.models.functions import TruncDate, TruncMonth
from django.utils.dateparse import parse_date
from django.db import transaction
from .models import StoreSettings

@transaction.atomic
def process_razorpay_refund(order):
    if order.payment_method != 'Razorpay':
        return False, 'This order was not paid using Razorpay.'

    if order.payment_status == 'Refunded':
        return False, 'Refund has already been processed.'

    if order.payment_status != 'Paid':
        return False, 'Only paid orders can be refunded.'

    if not order.razorpay_payment_id:
        return False, 'Verified Razorpay payment is required.'

    try:
        wallet, created = Wallet.objects.get_or_create(
            user=order.user
        )

        wallet = Wallet.objects.select_for_update().get(
            pk=wallet.pk
        )

        # Prevent duplicate wallet refund
        if WalletTransaction.objects.filter(
            wallet=wallet,
            order=order
        ).exists():
            return False, 'Refund has already been credited.'

        refund_amount = order.total_amount

        wallet.balance += refund_amount
        wallet.save(update_fields=['balance'])

        WalletTransaction.objects.create(
            wallet=wallet,
            order=order,
            amount=refund_amount,
            description=f'Refund for cancelled order #{order.id}'
        )

        order.payment_status = 'Refunded'
        order.save(update_fields=['payment_status'])

        return True, 'Refund credited to Eloria Wallet.'

    except Exception as e:
        return False, str(e)

class CouponSerializer(serializers.ModelSerializer):
    class Meta:
        model = Coupon
        fields = '__all__'
        read_only_fields = ('id', 'used_count', 'created_at')


def get_product_offer_price(product, base_price=None):
    """
    Return the best active offer price.
    Supports normal product price and variant price.
    """
    original_price = (
        base_price if base_price is not None else product.price
    )

    original_price = Decimal(str(original_price))
    now = timezone.now()

    offers = Offer.objects.filter(
        product=product,
        is_active=True,
        valid_from__lte=now,
        valid_until__gte=now
    )

    final_price = original_price

    for offer in offers:
        discount_value = Decimal(str(offer.discount_value))

        if offer.discount_type == 'Percentage':
            discount = (
                original_price * discount_value / Decimal('100')
            )
        else:
            discount = discount_value

        offer_price = max(
            Decimal('0.00'),
            original_price - discount
        ).quantize(Decimal('0.01'))

        if offer_price < final_price:
            final_price = offer_price

    return final_price.quantize(Decimal('0.01'))


def calculate_coupon_discount(coupon, subtotal):
    now = timezone.now()

    if not coupon.is_active:
        return None, 'This coupon is inactive.'

    if now < coupon.valid_from or now > coupon.valid_until:
        return None, 'This coupon has expired or is not yet valid.'

    if (
        coupon.usage_limit is not None
        and coupon.used_count >= coupon.usage_limit
    ):
        return None, 'This coupon usage limit has been reached.'

    if subtotal < coupon.minimum_order_amount:
        return None, 'Minimum order amount is not reached.'

    if coupon.discount_type == 'Percentage':
        discount = (
            subtotal * coupon.discount_value / Decimal('100')
        )

        if coupon.maximum_discount is not None:
            discount = min(discount, coupon.maximum_discount)
    else:
        discount = coupon.discount_value

    discount = min(discount, subtotal)

    return discount.quantize(Decimal('0.01')), None
class AvailableCouponListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        now = timezone.now()

        coupons = Coupon.objects.filter(
            is_active=True,
            valid_from__lte=now,
            valid_until__gte=now
        ).filter(
            Q(usage_limit__isnull=True) |
            Q(used_count__lt=F('usage_limit'))
        ).order_by('-created_at')

        data = [
            {
                'code': coupon.code,
                'discount_type': coupon.discount_type,
                'discount_value': str(coupon.discount_value),
                'minimum_order_amount': str(
                    coupon.minimum_order_amount
                ),
                'maximum_discount': (
                    str(coupon.maximum_discount)
                    if coupon.maximum_discount is not None
                    else None
                ),
                'valid_until': coupon.valid_until.isoformat()
            }
            for coupon in coupons
        ]

        return Response(data)


class CouponValidateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        code = request.data.get('code', '').strip().upper()
        items = request.data.get('items', [])

        if not code or not items:
            return Response(
                {
                    'error': 'Coupon code and cart items are required.',
                    'message': 'Coupon code and cart items are required.'
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            coupon = Coupon.objects.get(code=code)
        except Coupon.DoesNotExist:
            return Response(
                {
                    'error': 'Invalid coupon code.',
                    'message': 'Invalid coupon code.'
                },
                status=status.HTTP_404_NOT_FOUND
            )

        subtotal = Decimal('0.00')

        for item in items:
            product_id = (
                item.get('product_id')
                or item.get('product')
                or item.get('id')
            )

            variant_id = item.get('variant_id') or item.get('variant')

            try:
                quantity = int(item.get('quantity', 0))

                if quantity <= 0:
                    raise ValueError

                product = Product.objects.get(
                    id=product_id,
                    is_published=True,
                    is_deleted=False,
                    category__is_deleted=False
                )

                if variant_id:
                    variant = ProductVariant.objects.get(
                        id=variant_id,
                        product=product,
                        is_active=True
                    )
                    base_price = variant.price
                else:
                    base_price = product.price

            except (
                Product.DoesNotExist,
                ProductVariant.DoesNotExist,
                TypeError,
                ValueError
            ):
                return Response(
                    {
                        'error': 'Invalid product, variant or quantity.',
                        'message': 'Invalid product, variant or quantity.'
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            offer_price = get_product_offer_price(
                product,
                base_price
            )

            subtotal += offer_price * quantity

        discount, error = calculate_coupon_discount(
            coupon,
            subtotal
        )

        if error:
            return Response(
                {
                    'error': error,
                    'message': error
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        return Response({
            'valid': True,
            'message': 'Coupon applied successfully.',
            'code': coupon.code,
            'coupon_code': coupon.code,
            'discount_amount': str(discount),
            'discount': str(discount),
            'subtotal': str(subtotal),
        })


class AdminCouponListCreateView(generics.ListCreateAPIView):
    queryset = Coupon.objects.all().order_by('-created_at')
    serializer_class = CouponSerializer
    permission_classes = [IsAdminUser]


class AdminCouponDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Coupon.objects.all()
    serializer_class = CouponSerializer
    permission_classes = [IsAdminUser]


# ADMIN OFFER MANAGEMENT

class AdminOfferListCreateView(generics.ListCreateAPIView):
    serializer_class = OfferSerializer
    permission_classes = [IsAdminUser]
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = ['name', 'product__name']
    ordering_fields = [
        'created_at',
        'valid_from',
        'valid_until',
        'discount_value'
    ]
    ordering = ['-created_at']
    pagination_class = ProductPagination

    def get_queryset(self):
        return Offer.objects.select_related(
            'product'
        ).all()


class AdminOfferDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = OfferSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        return Offer.objects.select_related(
            'product'
        ).all()


class ProductListView(generics.ListAPIView):
    serializer_class = ProductSerializer
    permission_classes = [AllowAny]
    filter_backends = [SearchFilter, OrderingFilter]
    pagination_class = ProductPagination
    ordering_fields = ['name', 'price']
    search_fields = ['name', 'description']

    def get_queryset(self):
        queryset = Product.objects.filter(
            is_published=True,
            is_deleted=False,
            category__is_deleted=False
        ).filter(
            Q(stock__gt=0) |
            Q(
                variants__is_active=True,
                variants__stock__gt=0
            )
        ).select_related(
            'category'
                ).prefetch_related(
            'images',
            'variants'
        ).distinct().order_by('id')

        # Blocked user check
        if self.request.user.is_authenticated:
            if UserProfile.objects.filter(
                user=self.request.user,
                is_blocked=True
            ).exists():
                return Product.objects.none()

        category_id = self.request.query_params.get('category')

        if category_id and category_id.isdigit():
            queryset = queryset.filter(
                category_id=category_id
            )

        min_price = self.request.query_params.get('min_price')
        max_price = self.request.query_params.get('max_price')

        if min_price:
            queryset = queryset.filter(
                price__gte=min_price
            )

        if max_price:
            queryset = queryset.filter(
                price__lte=max_price
            )

        return queryset

class ProductDetailView(generics.RetrieveAPIView):
    serializer_class = ProductSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        return Product.objects.filter(
            is_published=True,
            is_deleted=False,
            category__is_deleted=False
        ).prefetch_related('images')



class OrderCreateView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        address_id = request.data.get('address')
        items = request.data.get('items')
        payment_method = request.data.get('payment_method', 'COD')
        coupon_code = request.data.get('coupon_code', '').strip().upper()

        if payment_method != 'COD':
            return Response(
                {'error': 'Invalid payment method.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not address_id or not isinstance(items, list) or not items:
            return Response(
                {'error': 'Address and cart items are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            address = Address.objects.get(
                id=address_id,
                user=request.user,
                is_deleted=False
            )
        except Address.DoesNotExist:
            return Response(
                {'error': 'Invalid delivery address.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        cart_items = {}

        for item in items:
            try:
                product_id = int(item.get('product'))
                quantity = item.get('quantity')
                variant_id = item.get('variant')
                variant_id = int(variant_id) if variant_id else None
            except (TypeError, ValueError, AttributeError):
                return Response(
                    {'error': 'Invalid product, variant or quantity.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            if (
                not isinstance(quantity, int)
                or isinstance(quantity, bool)
                or quantity <= 0
            ):
                return Response(
                    {'error': 'Invalid product or quantity.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            key = (product_id, variant_id)
            cart_items[key] = cart_items.get(key, 0) + quantity

        product_ids = {key[0] for key in cart_items}

        products = Product.objects.select_for_update().filter(
            id__in=product_ids,
            is_published=True,
            is_deleted=False,
            category__is_deleted=False
        )

        product_map = {product.id: product for product in products}

        if len(product_map) != len(product_ids):
            return Response(
                {'error': 'One or more products are unavailable.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        variant_ids = {
            key[1] for key in cart_items if key[1] is not None
        }

        variants = ProductVariant.objects.select_for_update().filter(
            id__in=variant_ids,
            is_active=True
        )

        variant_map = {variant.id: variant for variant in variants}

        if len(variant_map) != len(variant_ids):
            return Response(
                {'error': 'One or more selected sizes are unavailable.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        subtotal = Decimal('0.00')
        order_prices = {}

        for (product_id, variant_id), quantity in cart_items.items():
            product = product_map[product_id]
            variant = variant_map.get(variant_id)

            if variant_id:
                if variant.product_id != product_id:
                    return Response(
                        {'error': 'Selected size does not match product.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                if variant.stock < quantity:
                    return Response(
                        {
                            'error': (
                                f'Insufficient stock for '
                                f'{product.name} ({variant.size}).'
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST
                    )

                base_price = variant.price

            else:
                if product.variants.filter(is_active=True).exists():
                    return Response(
                        {
                            'error': (
                                f'Please select a size for {product.name}.'
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST
                    )

                if product.stock < quantity:
                    return Response(
                        {
                            'error': (
                                f'Insufficient stock for {product.name}.'
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST
                    )

                base_price = product.price

            final_price = get_product_offer_price(
                product,
                base_price
            )

            order_prices[(product_id, variant_id)] = final_price
            subtotal += final_price * quantity

        coupon = None
        coupon_discount = Decimal('0.00')

        if coupon_code:
            coupon = Coupon.objects.select_for_update().filter(
                code=coupon_code
            ).first()

            if coupon is None:
                return Response(
                    {'error': 'Invalid coupon code.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            coupon_discount, error = calculate_coupon_discount(
                coupon,
                subtotal
            )

            if error:
                return Response(
                    {'error': error},
                    status=status.HTTP_400_BAD_REQUEST
                )

        taxable_amount = max(
            Decimal('0.00'),
            subtotal - coupon_discount
        )

        shipping_charge = (
            Decimal('0.00')
            if subtotal >= Decimal('2000.00')
            else Decimal('100.00')
        )

        tax_amount = (
    taxable_amount * Decimal('0.01')
).quantize(Decimal('0.01'))

        total = (
            taxable_amount + shipping_charge + tax_amount
        ).quantize(Decimal('0.01'))

        order = Order.objects.create(
            user=request.user,
            address=address,
            subtotal=subtotal,
            discount_amount=coupon_discount,
            coupon=coupon,
            shipping_charge=shipping_charge,
            tax_amount=tax_amount,
            total_amount=total,
            payment_method=payment_method
        )

        for (product_id, variant_id), quantity in cart_items.items():
            product = product_map[product_id]
            variant = variant_map.get(variant_id)

            OrderItem.objects.create(
                order=order,
                product=product,
                product_name=product.name,
                variant=variant,
                variant_size=variant.size if variant else '',
                unit_price=order_prices[(product_id, variant_id)],
                quantity=quantity
            )

            if variant:
                variant.stock -= quantity
                variant.save(update_fields=['stock'])
            else:
                product.stock -= quantity
                product.save(update_fields=['stock'])

        if coupon:
            coupon.used_count += 1
            coupon.save(update_fields=['used_count'])

        return Response(
            OrderSerializer(order).data,
            status=status.HTTP_201_CREATED
        )


class CategoryListCreateView(generics.ListCreateAPIView):
    serializer_class = CategorySerializer
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = ['name', 'description']
    ordering_fields = ['name', 'created_at']
    ordering = ['-created_at']
    pagination_class = ProductPagination

    def get_queryset(self):
        return Category.objects.filter(is_deleted=False)

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAdminUser()]
        return [AllowAny()]


def get_razorpay_client():
    if not settings.RAZORPAY_KEY_ID or not settings.RAZORPAY_KEY_SECRET:
        return None

    return razorpay.Client(
        auth=(
            settings.RAZORPAY_KEY_ID,
            settings.RAZORPAY_KEY_SECRET
        )
    )




class RazorpayOrderCreateView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        client = get_razorpay_client()

        if client is None:
            return Response(
                {'error': 'Razorpay API keys are not configured.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        address_id = request.data.get('address')
        items = request.data.get('items')
        coupon_code = str(
            request.data.get('coupon_code') or ''
        ).strip().upper()

        if not address_id or not isinstance(items, list) or not items:
            return Response(
                {'error': 'Address and cart items are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            address = Address.objects.get(
                id=address_id,
                user=request.user,
                is_deleted=False
            )
        except Address.DoesNotExist:
            return Response(
                {'error': 'Invalid delivery address.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        cart_items = {}

        for item in items:
            try:
                product_id = int(item.get('product'))
                quantity = item.get('quantity')
                variant_id = item.get('variant')
                variant_id = int(variant_id) if variant_id else None

            except (TypeError, ValueError, AttributeError):
                return Response(
                    {'error': 'Invalid product, variant or quantity.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            if (
                not isinstance(quantity, int)
                or isinstance(quantity, bool)
                or quantity <= 0
            ):
                return Response(
                    {'error': 'Invalid product or quantity.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            key = (product_id, variant_id)
            cart_items[key] = cart_items.get(key, 0) + quantity

        product_ids = {key[0] for key in cart_items}

        products = Product.objects.select_for_update().filter(
            id__in=product_ids,
            is_published=True,
            is_deleted=False,
            category__is_deleted=False
        )

        product_map = {
            product.id: product for product in products
        }

        if len(product_map) != len(product_ids):
            return Response(
                {'error': 'One or more products are unavailable.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        variant_ids = {
            key[1] for key in cart_items if key[1] is not None
        }

        variants = ProductVariant.objects.select_for_update().filter(
            id__in=variant_ids,
            is_active=True
        )

        variant_map = {
            variant.id: variant for variant in variants
        }

        if len(variant_map) != len(variant_ids):
            return Response(
                {'error': 'One or more selected sizes are unavailable.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        subtotal = Decimal('0.00')
        order_prices = {}

        for (product_id, variant_id), quantity in cart_items.items():
            product = product_map[product_id]
            variant = variant_map.get(variant_id)

            if variant_id:
                if variant.product_id != product_id:
                    return Response(
                        {'error': 'Selected size does not match product.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                if variant.stock < quantity:
                    return Response(
                        {
                            'error': (
                                f'Insufficient stock for '
                                f'{product.name} ({variant.size}).'
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST
                    )

                base_price = variant.price

            else:
                if product.variants.filter(is_active=True).exists():
                    return Response(
                        {
                            'error': (
                                f'Please select a size for {product.name}.'
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST
                    )

                if product.stock < quantity:
                    return Response(
                        {
                            'error': (
                                f'Insufficient stock for {product.name}.'
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST
                    )

                base_price = product.price

            final_price = get_product_offer_price(
                product,
                base_price
            )

            order_prices[(product_id, variant_id)] = final_price
            subtotal += final_price * quantity

        coupon = None
        coupon_discount = Decimal('0.00')

        if coupon_code:
            coupon = Coupon.objects.select_for_update().filter(
                code=coupon_code
            ).first()

            if coupon is None:
                return Response(
                    {'error': 'Invalid coupon code.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            coupon_discount, error = calculate_coupon_discount(
                coupon,
                subtotal
            )

            if error:
                return Response(
                    {'error': error},
                    status=status.HTTP_400_BAD_REQUEST
                )

        taxable_amount = max(
            Decimal('0.00'),
            subtotal - coupon_discount
        )

        shipping_charge = (
            Decimal('0.00')
            if subtotal >= Decimal('2000.00')
            else Decimal('100.00')
        )

        tax_amount = (
    taxable_amount * Decimal('0.01')
).quantize(Decimal('0.01'))

        total = (
            taxable_amount + shipping_charge + tax_amount
        ).quantize(Decimal('0.01'))

        try:
            razorpay_order = client.order.create({
                'amount': int(total * 100),
                'currency': 'INR',
                'receipt': (
                    f'eloria_{request.user.id}_'
                    f'{int(timezone.now().timestamp())}'
                ),
            })
        except Exception:
            return Response(
                {'error': 'Unable to create Razorpay order. Please try again.'},
                status=status.HTTP_502_BAD_GATEWAY
            )

        order = Order.objects.create(
            user=request.user,
            address=address,
            subtotal=subtotal,
            discount_amount=coupon_discount,
            coupon=coupon,
            shipping_charge=shipping_charge,
            tax_amount=tax_amount,
            total_amount=total,
            payment_method='Razorpay',
            payment_status='Pending',
            razorpay_order_id=razorpay_order['id']
        )

        for (product_id, variant_id), quantity in cart_items.items():
            product = product_map[product_id]
            variant = variant_map.get(variant_id)

            OrderItem.objects.create(
                order=order,
                product=product,
                product_name=product.name,
                variant=variant,
                variant_size=variant.size if variant else '',
                unit_price=order_prices[(product_id, variant_id)],
                quantity=quantity
            )

            if variant:
                variant.stock -= quantity
                variant.save(update_fields=['stock'])
            else:
                product.stock -= quantity
                product.save(update_fields=['stock'])

        if coupon:
            coupon.used_count += 1
            coupon.save(update_fields=['used_count'])

        return Response(
            {
                'message': 'Razorpay order created successfully.',
                'order': OrderSerializer(order).data,
                'order_id': order.id,
                'razorpay_order_id': razorpay_order['id'],
                'amount': razorpay_order['amount'],
                'currency': razorpay_order['currency'],
                'key_id': settings.RAZORPAY_KEY_ID,
            },
            status=status.HTTP_201_CREATED
        )

class RazorpayPaymentVerifyView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        try:
            order = Order.objects.select_for_update().get(
                id=pk,
                user=request.user,
                payment_method='Razorpay'
            )
        except Order.DoesNotExist:
            return Response(
                {'error': 'Razorpay order not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        if order.payment_status == 'Paid':
            return Response({
                'message': 'Payment already verified.',
                'order': OrderSerializer(order).data
            })

        if order.status == 'Cancelled' or order.payment_status != 'Pending':
            return Response(
                {'error': 'This payment cannot be verified.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        razorpay_order_id = request.data.get('razorpay_order_id')
        razorpay_payment_id = request.data.get('razorpay_payment_id')
        razorpay_signature = request.data.get('razorpay_signature')

        if (
            not razorpay_order_id
            or not razorpay_payment_id
            or not razorpay_signature
            or razorpay_order_id != order.razorpay_order_id
        ):
            return Response(
                {'error': 'Invalid payment details.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        client = get_razorpay_client()

        if client is None:
            return Response(
                {'error': 'Razorpay API keys are not configured.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        try:
            client.utility.verify_payment_signature({
                'razorpay_order_id': razorpay_order_id,
                'razorpay_payment_id': razorpay_payment_id,
                'razorpay_signature': razorpay_signature
            })
        except Exception:
            return Response(
                {'error': 'Payment signature verification failed.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        order.payment_status = 'Paid'
        order.razorpay_payment_id = razorpay_payment_id
        order.razorpay_signature = razorpay_signature

        order.save(update_fields=[
            'payment_status',
            'razorpay_payment_id',
            'razorpay_signature'
        ])

        return Response({
            'message': 'Payment successful.',
            'order': OrderSerializer(order).data
        }, status=status.HTTP_200_OK)

class RazorpayPaymentFailureView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        try:
            order = Order.objects.select_for_update().get(
                id=pk,
                user=request.user,
                payment_method='Razorpay'
            )
        except Order.DoesNotExist:
            return Response(
                {'error': 'Razorpay order not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        if order.payment_status == 'Paid':
            return Response(
                {'error': 'This order is already paid.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if order.payment_status == 'Failed':
            return Response({
                'message': 'Payment is already marked as failed.',
                'order': OrderSerializer(order).data
            })

        if order.status == 'Cancelled':
            return Response(
                {'error': 'This order is cancelled.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Restore stock only once.
        for item in order.items.all():

            if item.variant_id:
                variant = ProductVariant.objects.select_for_update().filter(
                    pk=item.variant_id
                ).first()

                if variant:
                    variant.stock += item.quantity
                    variant.save(update_fields=['stock'])

            else:
                product = Product.objects.select_for_update().filter(
                    pk=item.product_id
                ).first()

                if product:
                    product.stock += item.quantity
                    product.save(update_fields=['stock'])

        # Release coupon usage for failed payment.
        if order.coupon_id:
            coupon = Coupon.objects.select_for_update().filter(
                pk=order.coupon_id
            ).first()

            if coupon and coupon.used_count > 0:
                coupon.used_count -= 1
                coupon.save(update_fields=['used_count'])

        order.payment_status = 'Failed'
        order.save(update_fields=['payment_status'])

        return Response({
            'message': 'Payment failed. Stock and coupon usage restored.',
            'order': OrderSerializer(order).data
        }, status=status.HTTP_200_OK)



class RazorpayPaymentRetryView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        try:
            order = Order.objects.select_for_update().get(
                id=pk,
                user=request.user,
                payment_method='Razorpay'
            )
        except Order.DoesNotExist:
            return Response(
                {'error': 'Order not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        if order.status != 'Pending' or order.payment_status != 'Failed':
            return Response(
                {'error': 'This order cannot be retried.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        client = get_razorpay_client()

        if client is None:
            return Response(
                {'error': 'Razorpay API keys are not configured.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        items = list(order.items.all())

        # Separate variant items and normal product items.
        variant_ids = [
            item.variant_id for item in items if item.variant_id
        ]
        product_ids = [
            item.product_id for item in items if not item.variant_id
        ]

        variants = ProductVariant.objects.select_for_update().filter(
            id__in=variant_ids
        )
        variant_map = {
            variant.id: variant for variant in variants
        }

        products = Product.objects.select_for_update().filter(
            id__in=product_ids
        )
        product_map = {
            product.id: product for product in products
        }

        # Combine quantities to handle repeated items safely.
        required_variants = {}
        required_products = {}

        for item in items:
            if item.variant_id:
                required_variants[item.variant_id] = (
                    required_variants.get(item.variant_id, 0)
                    + item.quantity
                )
            else:
                required_products[item.product_id] = (
                    required_products.get(item.product_id, 0)
                    + item.quantity
                )

        # Check variant stock.
        for variant_id, quantity in required_variants.items():
            variant = variant_map.get(variant_id)

            if (
                variant is None
                or not variant.is_active
                or variant.stock < quantity
            ):
                return Response(
                    {'error': 'Insufficient stock for an ordered variant.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        # Check normal product stock.
        for product_id, quantity in required_products.items():
            product = product_map.get(product_id)

            if product is None or product.stock < quantity:
                return Response(
                    {'error': 'Insufficient stock for an ordered product.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        receipt = (
            f"eloria-{request.user.id}-{uuid.uuid4().hex[:20]}"
        )

        try:
            razorpay_order = client.order.create({
                'amount': int(order.total_amount * 100),
                'currency': 'INR',
                'receipt': receipt
            })
        except Exception:
            return Response(
                {'error': 'Unable to retry Razorpay payment.'},
                status=status.HTTP_502_BAD_GATEWAY
            )

        # Reserve variant stock.
        for variant_id, quantity in required_variants.items():
            variant = variant_map[variant_id]
            variant.stock -= quantity
            variant.save(update_fields=['stock'])

        # Reserve normal product stock.
        for product_id, quantity in required_products.items():
            product = product_map[product_id]
            product.stock -= quantity
            product.save(update_fields=['stock'])

        # Restore coupon usage for the new payment attempt.
        if order.coupon_id:
            coupon = Coupon.objects.select_for_update().filter(
                pk=order.coupon_id
            ).first()

            if coupon:
                coupon.used_count += 1
                coupon.save(update_fields=['used_count'])

        order.payment_status = 'Pending'
        order.razorpay_order_id = razorpay_order['id']
        order.razorpay_payment_id = None
        order.razorpay_signature = None

        order.save(update_fields=[
            'payment_status',
            'razorpay_order_id',
            'razorpay_payment_id',
            'razorpay_signature'
        ])

        return Response({
            'message': 'Payment retry order created.',
            'order_id': order.id,
            'razorpay_order_id': razorpay_order['id'],
            'amount': razorpay_order['amount'],
            'currency': razorpay_order['currency'],
            'key_id': settings.RAZORPAY_KEY_ID
        }, status=status.HTTP_200_OK)

class CategoryDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = CategorySerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        return Category.objects.filter(is_deleted=False)


class CategoryDeleteView(APIView):
    permission_classes = [IsAdminUser]

    def delete(self, request, pk):
        try:
            category = Category.objects.get(
                pk=pk,
                is_deleted=False
            )
        except Category.DoesNotExist:
            return Response(
                {'error': 'Category not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        category.is_deleted = True
        category.save(update_fields=['is_deleted'])

        return Response(
            {'message': 'Category deleted successfully.'},
            status=status.HTTP_200_OK
        )


class AdminDeletedCategoryListView(generics.ListAPIView):
    serializer_class = CategorySerializer
    permission_classes = [IsAdminUser]
    pagination_class = ProductPagination

    def get_queryset(self):
        return Category.objects.filter(
            is_deleted=True
        ).order_by('-created_at')


class AdminCategoryRestoreView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request, pk):
        try:
            category = Category.objects.get(pk=pk, is_deleted=True)
        except Category.DoesNotExist:
            return Response(
                {'error': 'Deleted category not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        category.is_deleted = False
        category.save(update_fields=['is_deleted'])

        return Response(
            {'message': 'Category restored successfully.'},
            status=status.HTTP_200_OK
        )


class AdminProductListCreateView(generics.ListCreateAPIView):
    serializer_class = AdminProductSerializer
    permission_classes = [IsAdminUser]
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = ['name', 'description']
    ordering_fields = ['name', 'price', 'created_at']
    ordering = ['-created_at']
    pagination_class = ProductPagination
    parser_classes = [MultiPartParser, FormParser]

    def get_queryset(self):
        return Product.objects.filter(
            is_deleted=False
        ).select_related('category').prefetch_related('images')

    def perform_create(self, serializer):
        product = serializer.save()

        images = self.request.FILES.getlist('images')

        for index, image in enumerate(images):
            ProductImage.objects.create(
                product=product,
                image=image,
                is_primary=(index == 0)
            )


class AdminProductDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = AdminProductSerializer
    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser]

    def get_queryset(self):
        return Product.objects.filter(
            is_deleted=False
        ).select_related('category').prefetch_related('images')

    def perform_update(self, serializer):
        product = serializer.save()

        images = self.request.FILES.getlist('images')

        for image in images:
            ProductImage.objects.create(
                product=product,
                image=image,
                is_primary=not product.images.filter(
                    is_primary=True
                ).exists()
            )



class AdminProductImageDeleteView(generics.DestroyAPIView):
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        return ProductImage.objects.filter(
            product__is_deleted=False
        )

    def perform_destroy(self, instance):
        product = instance.product
        was_primary = instance.is_primary

        if instance.image:
            instance.image.delete(save=False)

        instance.delete()

        if was_primary:
            next_image = ProductImage.objects.filter(
                product=product
            ).order_by('id').first()

            if next_image:
                next_image.is_primary = True
                next_image.save(update_fields=['is_primary'])



class AdminProductDeleteView(APIView):
    permission_classes = [IsAdminUser]

    def delete(self, request, pk):
        try:
            product = Product.objects.get(
                pk=pk,
                is_deleted=False
            )
        except Product.DoesNotExist:
            return Response(
                {'error': 'Product not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        product.is_deleted = True
        product.save(update_fields=['is_deleted'])

        return Response(
            {'message': 'Product deleted successfully.'},
            status=status.HTTP_200_OK
        )


class AdminDeletedProductListView(generics.ListAPIView):
    serializer_class = AdminProductSerializer
    permission_classes = [IsAdminUser]
    pagination_class = ProductPagination

    def get_queryset(self):
        return Product.objects.filter(
            is_deleted=True
        ).select_related(
            'category'
        ).prefetch_related(
            'images'
        ).order_by('-created_at')


class AdminProductRestoreView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request, pk):
        try:
            product = Product.objects.get(pk=pk, is_deleted=True)
        except Product.DoesNotExist:
            return Response(
                {'error': 'Deleted product not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        if product.category.is_deleted:
            return Response(
                {'error': 'Restore the product category first.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        product.is_deleted = False
        product.save(update_fields=['is_deleted'])

        return Response(
            {'message': 'Product restored successfully.'},
            status=status.HTTP_200_OK
        )


# ADMIN ORDER MANAGEMENT

class AdminOrderListView(generics.ListAPIView):
    serializer_class = AdminOrderSerializer
    permission_classes = [IsAdminUser]
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = ['user__username', 'status']
    ordering_fields = ['created_at', 'total_amount']
    ordering = ['-created_at']
    pagination_class = ProductPagination

    def get_queryset(self):
        queryset = Order.objects.select_related(
            'user', 'address'
        ).prefetch_related('items')

        # Filter orders by status
        order_status = self.request.query_params.get('status')

        if order_status:
            queryset = queryset.filter(status__iexact=order_status)

        return queryset

class AdminReturnRequestListView(generics.ListAPIView):
    serializer_class = AdminOrderSerializer
    permission_classes = [IsAdminUser]
    pagination_class = ProductPagination

    def get_queryset(self):
        return Order.objects.filter(
            return_requested=True
        ).select_related(
            'user', 'address'
        ).prefetch_related(
            'items'
        ).order_by('-created_at')





class AdminOrderDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = AdminOrderSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        return Order.objects.select_related(
            'user', 'address'
        ).prefetch_related('items')

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        order = self.get_queryset().select_for_update().filter(
            pk=kwargs['pk']
        ).first()

        if order is None:
            return Response(
                {'error': 'Order not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        new_status = request.data.get('status')

        allowed_transitions = {
            'Pending': ['Confirmed', 'Cancelled'],
            'Confirmed': ['Shipped', 'Cancelled'],
            'Shipped': ['Out for Delivery'],
            'Out for Delivery': ['Delivered'],
            'Delivered': [],
            'Cancelled': [],
        }

        if not new_status:
            return Response(
                {'error': 'Status is required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if new_status not in allowed_transitions.get(order.status, []):
            return Response(
                {
                    'error': (
                        f'Cannot change status from '
                        f'{order.status} to {new_status}.'
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        if (
            new_status == 'Confirmed'
            and order.payment_method == 'Razorpay'
            and order.payment_status != 'Paid'
        ):
            return Response(
                {'error': 'Cannot confirm an unpaid Razorpay order.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if new_status == 'Cancelled':

            if (
                order.payment_method == 'Razorpay'
                and order.payment_status == 'Pending'
            ):
                return Response(
                    {'error': 'Razorpay payment is still pending.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            if (
                order.payment_method == 'Razorpay'
                and order.payment_status == 'Paid'
            ):
                return Response(
                    {
                        'error': (
                            'Paid Razorpay orders require a refund '
                            'before cancellation.'
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Failed Razorpay payments already restored stock.
            if not (
                order.payment_method == 'Razorpay'
                and order.payment_status == 'Failed'
            ):
                items = list(order.items.all())

                variant_ids = [
                    item.variant_id for item in items if item.variant_id
                ]
                product_ids = [
                    item.product_id for item in items if not item.variant_id
                ]

                variants = ProductVariant.objects.select_for_update().filter(
                    id__in=variant_ids
                )
                variant_map = {
                    variant.id: variant for variant in variants
                }

                products = Product.objects.select_for_update().filter(
                    id__in=product_ids
                )
                product_map = {
                    product.id: product for product in products
                }

                for item in items:
                    if item.variant_id:
                        variant = variant_map.get(item.variant_id)

                        if variant:
                            variant.stock += item.quantity
                            variant.save(update_fields=['stock'])
                    else:
                        product = product_map.get(item.product_id)

                        if product:
                            product.stock += item.quantity
                            product.save(update_fields=['stock'])
            
            # Release coupon usage when admin cancels an order.
            # Failed Razorpay payments already released coupon usage.
            if order.coupon_id and not (
                order.payment_method == 'Razorpay'
                and order.payment_status == 'Failed'
            ):
                coupon = Coupon.objects.select_for_update().filter(
                    pk=order.coupon_id
                ).first()

                if coupon and coupon.used_count > 0:
                    coupon.used_count -= 1
                    coupon.save(update_fields=['used_count'])

            order.cancellation_reason = request.data.get(
                'cancellation_reason', ''
            )

        order.status = new_status

        update_fields = ['status']

        if new_status == 'Cancelled':
            update_fields.append('cancellation_reason')

        order.save(update_fields=update_fields)

        return Response(
            AdminOrderSerializer(order).data,
            status=status.HTTP_200_OK
        )

class MyOrderListView(generics.ListAPIView):
    serializer_class = OrderSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = ['status']
    ordering_fields = ['created_at', 'total_amount']
    ordering = ['-created_at']
    pagination_class = ProductPagination

    def get_queryset(self):
        return Order.objects.filter(
            user=self.request.user
        ).select_related(
            'address'
        ).prefetch_related('items')


class MyOrderDetailView(generics.RetrieveAPIView):
    serializer_class = OrderSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Order.objects.filter(
            user=self.request.user
        ).select_related(
            'address'
        ).prefetch_related('items')



class OrderCancelView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        try:
            order = Order.objects.select_for_update().get(
                id=pk,
                user=request.user
            )
        except Order.DoesNotExist:
            return Response(
                {'error': 'Order not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        if order.status not in ['Pending', 'Confirmed']:
            return Response(
                {'error': 'This order cannot be cancelled.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if (
            order.payment_method == 'Razorpay'
            and order.payment_status == 'Pending'
        ):
            return Response(
                {'error': 'Razorpay payment is still pending.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if (
            order.payment_method == 'Razorpay'
            and order.payment_status == 'Paid'
        ):
            success, message = process_razorpay_refund(order)

            if not success:
                return Response(
                    {'error': message},
                    status=status.HTTP_400_BAD_REQUEST
                )

        reason = request.data.get('reason', '').strip()

        # Restore stock unless Razorpay failure already restored it.
        if not (
            order.payment_method == 'Razorpay'
            and order.payment_status == 'Failed'
        ):
            for item in order.items.all():
                if item.variant_id:
                    variant = ProductVariant.objects.select_for_update().filter(
                        pk=item.variant_id
                    ).first()

                    if variant:
                        variant.stock += item.quantity
                        variant.save(update_fields=['stock'])
                else:
                    product = Product.objects.select_for_update().filter(
                        pk=item.product_id
                    ).first()

                    if product:
                        product.stock += item.quantity
                        product.save(update_fields=['stock'])

        # Release coupon usage unless Razorpay failure already did it.
        if order.coupon_id and not (
            order.payment_method == 'Razorpay'
            and order.payment_status == 'Failed'
        ):
            coupon = Coupon.objects.select_for_update().filter(
                pk=order.coupon_id
            ).first()

            if coupon and coupon.used_count > 0:
                coupon.used_count -= 1
                coupon.save(update_fields=['used_count'])

        order.status = 'Cancelled'
        order.cancellation_reason = reason

        order.save(update_fields=[
            'status',
            'cancellation_reason'
        ])

        return Response({
            'message': 'Order cancelled successfully.',
            'order': OrderSerializer(order).data
        }, status=status.HTTP_200_OK)


class OrderReturnRequestView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        try:
            order = Order.objects.select_for_update().get(
                id=pk,
                user=request.user
            )
        except Order.DoesNotExist:
            return Response(
                {'error': 'Order not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        if order.status != 'Delivered':
            return Response(
                {'error': 'Only delivered orders can be returned.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if order.return_requested:
            return Response(
                {'error': 'Return request already submitted.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        reason = request.data.get('reason', '').strip()

        if not reason:
            return Response(
                {'error': 'Return reason is required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        order.return_reason = reason
        order.return_requested = True
        order.return_status = 'Requested'

        order.save(update_fields=[
            'return_reason',
            'return_requested',
            'return_status'
        ])

        return Response({
            'message': 'Return request submitted successfully.',
            'order': OrderSerializer(order).data
        }, status=status.HTTP_200_OK)


# CUSTOMER INVOICE PDF DOWNLOAD

class OrderInvoiceView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        order = get_object_or_404(
            Order.objects.select_related(
                'user', 'address'
            ).prefetch_related('items'),
            id=pk,
            user=request.user
        )

        buffer = BytesIO()
        pdf = canvas.Canvas(buffer, pagesize=A4)

        width, height = A4
        y = height - 25 * mm

        # Company heading
        pdf.setFont('Helvetica-Bold', 22)
        pdf.drawString(25 * mm, y, 'MAISON ELORIA')

        y -= 15 * mm

        pdf.setFont('Helvetica-Bold', 16)
        pdf.drawString(25 * mm, y, 'INVOICE')

        y -= 12 * mm

        # Order details
        pdf.setFont('Helvetica', 10)

        pdf.drawString(25 * mm, y, f'Order ID: {order.id}')
        y -= 7 * mm

        pdf.drawString(
            25 * mm, y,
            f'Order Date: {order.created_at.strftime("%d-%m-%Y")}'
        )
        y -= 7 * mm

        pdf.drawString(
            25 * mm, y,
            f'Payment: {order.payment_method}'
        )
        y -= 7 * mm

        pdf.drawString(
            25 * mm, y,
            f'Status: {order.status}'
        )

        # Customer details
        y -= 15 * mm
        address = order.address

        pdf.setFont('Helvetica-Bold', 11)
        pdf.drawString(25 * mm, y, 'DELIVERY ADDRESS')

        y -= 8 * mm
        pdf.setFont('Helvetica', 10)

        address_lines = [
            address.full_name,
            address.phone_number,
            address.line1,
            address.line2,
            f'{address.city}, {address.state}',
            f'{address.postal_code}, {address.country}',
        ]

        for line in address_lines:
            if line:
                pdf.drawString(25 * mm, y, str(line)[:85])
                y -= 6 * mm

        # Product table
        y -= 10 * mm

        pdf.setFont('Helvetica-Bold', 10)
        pdf.drawString(25 * mm, y, 'Product')
        pdf.drawString(105 * mm, y, 'Qty')
        pdf.drawString(130 * mm, y, 'Price')
        pdf.drawString(165 * mm, y, 'Total')

        y -= 4 * mm
        pdf.line(25 * mm, y, 185 * mm, y)
        y -= 8 * mm

        pdf.setFont('Helvetica', 9)

        for item in order.items.all():

            if y < 35 * mm:
                pdf.showPage()
                y = height - 25 * mm
                pdf.setFont('Helvetica', 9)

            item_total = item.unit_price * item.quantity

            pdf.drawString(25 * mm, y, item.product_name[:35])
            pdf.drawRightString(115 * mm, y, str(item.quantity))
            pdf.drawRightString(155 * mm, y, str(item.unit_price))
            pdf.drawRightString(185 * mm, y, str(item_total))

            y -= 8 * mm

        # Price summary
        y -= 5 * mm
        pdf.line(25 * mm, y, 185 * mm, y)

        y -= 12 * mm
        pdf.setFont('Helvetica', 10)

        # Subtotal
        pdf.drawRightString(
            185 * mm, y,
            f'Subtotal: Rs. {order.subtotal}'
        )

        y -= 8 * mm

        # Shipping Charge
        shipping = order.shipping_charge

        shipping_text = (
            'Free'
            if shipping == 0
            else f'Rs. {shipping}'
        )

        pdf.drawRightString(
            185 * mm, y,
            f'Shipping Charge: {shipping_text}'
        )

        y -= 8 * mm

        # Tax
        pdf.drawRightString(
            185 * mm, y,
            f'Tax (5%): Rs. {order.tax_amount}'
        )

        y -= 5 * mm
        pdf.line(110 * mm, y, 185 * mm, y)

        y -= 10 * mm

        # Grand Total
        pdf.setFont('Helvetica-Bold', 12)

        pdf.drawRightString(
            185 * mm, y,
            f'Grand Total: Rs. {order.total_amount}'
        )

        # Thank you message
        y -= 20 * mm
        pdf.setFont('Helvetica', 10)

        pdf.drawString(
            25 * mm, y,
            'Thank you for shopping with Maison Eloria!'
        )

        pdf.save()
        buffer.seek(0)

        response = HttpResponse(
            buffer.getvalue(),
            content_type='application/pdf'
        )

        response['Content-Disposition'] = (
            f'attachment; filename="Eloria_Invoice_{order.id}.pdf"'
        )

        return response



class WalletView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        wallet, created = Wallet.objects.get_or_create(
            user=request.user
        )

        transactions = wallet.transactions.all()

        return Response({
            'balance': wallet.balance,
            'transactions': [
                {
                    'id': item.id,
                    'order_id': item.order_id,
                    'amount': item.amount,
                    'description': item.description,
                    'created_at': item.created_at,
                }
                for item in transactions
            ]
        }, status=status.HTTP_200_OK)



class AdminReturnDecisionView(APIView):
    permission_classes = [IsAdminUser]

    @transaction.atomic
    def post(self, request, pk):
        try:
            order = Order.objects.select_for_update().get(
                pk=pk,
                return_requested=True
            )
        except Order.DoesNotExist:
            return Response(
                {'error': 'Return request not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        action = request.data.get('action')

        if order.return_status == 'Requested':

            if action == 'approve':
                order.return_status = 'Approved'

            elif action == 'reject':
                order.return_status = 'Rejected'

            else:
                return Response(
                    {'error': 'Action must be approve or reject.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            order.save(update_fields=['return_status'])

        elif order.return_status == 'Approved' and action == 'complete':

            # Refund to wallet only once.
            wallet, created = Wallet.objects.get_or_create(
                user=order.user
            )

            wallet = Wallet.objects.select_for_update().get(
                pk=wallet.pk
            )

            refund_transaction, transaction_created = (
                WalletTransaction.objects.get_or_create(
                    wallet=wallet,
                    order=order,
                    defaults={
                        'amount': order.total_amount,
                        'description': f'Refund for Order #{order.id}'
                    }
                )
            )

            if transaction_created:
                wallet.balance += order.total_amount
                wallet.save(update_fields=['balance', 'updated_at'])

            # Restore stock only once.
            if not order.return_stock_restored:

                for item in order.items.all():

                    if item.variant_id:
                        variant = ProductVariant.objects.select_for_update().filter(
                            pk=item.variant_id
                        ).first()

                        if variant:
                            variant.stock += item.quantity
                            variant.save(update_fields=['stock'])

                    else:
                        product = Product.objects.select_for_update().filter(
                            pk=item.product_id
                        ).first()

                        if product:
                            product.stock += item.quantity
                            product.save(update_fields=['stock'])

                order.return_stock_restored = True

            order.return_status = 'Completed'

            update_fields = [
                'return_status',
                'return_stock_restored'
            ]

            # Mark Razorpay payment as refunded.
            # The actual refund is credited to Eloria Wallet.
            if order.payment_method == 'Razorpay':
                order.payment_status = 'Refunded'
                update_fields.append('payment_status')

            order.save(update_fields=update_fields)

        else:
            return Response(
                {'error': 'This return request cannot be updated.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        return Response({
            'message': 'Return request updated successfully.',
            'order': AdminOrderSerializer(order).data
        }, status=status.HTTP_200_OK)

    @transaction.atomic
    def delete(self, request, pk):
        try:
            order = Order.objects.select_for_update().get(
                pk=pk,
                return_requested=True
            )
        except Order.DoesNotExist:
            return Response(
                {'error': 'Return request not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        if order.return_status in ['Approved', 'Completed']:
            return Response(
                {
                    'error': (
                        'Approved or completed return requests '
                        'cannot be deleted.'
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        order.return_requested = False
        order.return_reason = ''
        order.return_status = 'Not Requested'

        order.save(update_fields=[
            'return_requested',
            'return_reason',
            'return_status'
        ])

        return Response(
            {'message': 'Return request deleted successfully.'},
            status=status.HTTP_200_OK
        )


# CUSTOMER PRODUCT REVIEWS



class ProductReviewListCreateView(generics.ListCreateAPIView):
    serializer_class = ProductReviewSerializer
    pagination_class = ProductPagination

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAuthenticated()]
        return [AllowAny()]

    def get_product(self):
        return get_object_or_404(
            Product,
            pk=self.kwargs['pk'],
            is_published=True,
            is_deleted=False,
            category__is_deleted=False
        )

    def get_queryset(self):
        product = self.get_product()

        return ProductReview.objects.filter(
            product=product
        ).select_related('user').order_by('-created_at')

    def perform_create(self, serializer):
        product = self.get_product()

        if UserProfile.objects.filter(
            user=self.request.user,
            is_blocked=True
        ).exists():
            raise serializers.ValidationError(
                'Your account is blocked.'
            )

        serializer.save(
            product=product,
            user=self.request.user
        )


class CustomerProductReviewUpdateView(generics.UpdateAPIView):
    serializer_class = ProductReviewSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return ProductReview.objects.filter(
            user=self.request.user
        )


# ADMIN REVIEW MANAGEMENT

class AdminReviewListView(generics.ListAPIView):
    serializer_class = ProductReviewSerializer
    permission_classes = [IsAdminUser]
    pagination_class = ProductPagination
    filter_backends = [SearchFilter, OrderingFilter]

    search_fields = [
        'user__username',
        'product__name',
        'review'
    ]

    ordering_fields = [
        'created_at',
        'rating'
    ]

    ordering = ['-created_at']

    def get_queryset(self):
        return ProductReview.objects.select_related(
            'user',
            'product'
        ).all()


class AdminReviewDeleteView(generics.DestroyAPIView):
    serializer_class = ProductReviewSerializer
    permission_classes = [IsAdminUser]
    queryset = ProductReview.objects.select_related(
        'user',
        'product'
    ).all()    
# ADMIN DASHBOARD


class AdminDashboardView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        User = get_user_model()

        store_settings, created = StoreSettings.objects.get_or_create(
            pk=1
        )

        threshold = store_settings.low_stock_threshold

        total_products = Product.objects.filter(
            is_deleted=False
        ).count()

        total_orders = Order.objects.count()

        total_customers = User.objects.filter(
            is_staff=False,
            is_superuser=False
        ).count()

        products = Product.objects.filter(
            is_deleted=False
        ).select_related(
            'category'
        ).prefetch_related(
            'variants'
        )

        low_stock_products = []

        for product in products:
            active_variants = [
                variant
                for variant in product.variants.all()
                if variant.is_active
            ]

            if active_variants:
                low_stock_variants = [
                    variant
                    for variant in active_variants
                    if variant.stock <= threshold
                ]

                if low_stock_variants:
                    low_stock_products.append({
                        'id': product.id,
                        'name': product.name,
                        'stock': min(
                            variant.stock
                            for variant in low_stock_variants
                        ),
                        'category': product.category.name
                    })

            elif product.stock <= threshold:
                low_stock_products.append({
                    'id': product.id,
                    'name': product.name,
                    'stock': product.stock,
                    'category': product.category.name
                })

        low_stock_products.sort(
            key=lambda item: item['stock']
        )

        recent_orders = Order.objects.select_related(
            'user', 'address'
        ).prefetch_related(
            'items'
        ).order_by('-created_at')[:5]

        return Response({
            'total_products': total_products,
            'total_orders': total_orders,
            'total_customers': total_customers,
            'low_stock_threshold': threshold,
            'low_stock_count': len(low_stock_products),
            'low_stock_products': low_stock_products,
            'recent_orders': AdminOrderSerializer(
                recent_orders,
                many=True
            ).data
        })


# ADMIN SALES REPORT

class AdminSalesReportView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        start_date_text = request.query_params.get('start_date')
        end_date_text = request.query_params.get('end_date')
        period = request.query_params.get('period', 'daily')
        export_format = request.query_params.get('export')

        if period not in ['daily', 'monthly']:
            return Response(
                {'error': 'Period must be daily or monthly.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        start_date = None
        end_date = None

        if start_date_text:
            start_date = parse_date(start_date_text)

            if start_date is None:
                return Response(
                    {'error': 'Invalid start_date. Use YYYY-MM-DD.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        if end_date_text:
            end_date = parse_date(end_date_text)

            if end_date is None:
                return Response(
                    {'error': 'Invalid end_date. Use YYYY-MM-DD.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        if start_date and end_date and start_date > end_date:
            return Response(
                {'error': 'Start date cannot be after end date.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        orders = Order.objects.all()

        if start_date:
            orders = orders.filter(
                created_at__date__gte=start_date
            )

        if end_date:
            orders = orders.filter(
                created_at__date__lte=end_date
            )

        # Revenue: paid Razorpay orders and delivered COD orders.
        # Refunded Razorpay orders are excluded.
        revenue_orders = orders.filter(
            Q(
                payment_method='Razorpay',
                payment_status='Paid'
            ) |
            Q(
                payment_method='COD',
                status='Delivered'
            )
        ).exclude(
            status='Cancelled'
        )

        revenue_summary = revenue_orders.aggregate(
            revenue=Sum('total_amount'),
            paid_order_count=Count('id')
        )

        total_revenue = (
            revenue_summary['revenue'] or Decimal('0.00')
        )

        total_orders = orders.count()

        pending_orders = orders.filter(
            status='Pending'
        ).count()

        delivered_orders = orders.filter(
            status='Delivered'
        ).count()

        cancelled_orders = orders.filter(
            status='Cancelled'
        ).count()

        if period == 'monthly':
            sales_data = revenue_orders.annotate(
                period=TruncMonth('created_at')
            ).values(
                'period'
            ).annotate(
                orders_count=Count('id'),
                revenue=Sum('total_amount')
            ).order_by('period')

        else:
            sales_data = revenue_orders.annotate(
                period=TruncDate('created_at')
            ).values(
                'period'
            ).annotate(
                orders_count=Count('id'),
                revenue=Sum('total_amount')
            ).order_by('period')

        sales_list = [
            {
                'period': (
                    item['period'].strftime('%Y-%m')
                    if period == 'monthly'
                    else item['period'].strftime('%Y-%m-%d')
                ),
                'orders_count': item['orders_count'],
                'revenue': str(
                    item['revenue'] or Decimal('0.00')
                )
            }
            for item in sales_data
        ]

        # CSV download
        if export_format == 'csv':
            response = HttpResponse(
                content_type='text/csv'
            )

            response['Content-Disposition'] = (
                'attachment; filename="eloria_sales_report.csv"'
            )

            writer = csv.writer(response)

            writer.writerow([
                'Period',
                'Orders',
                'Revenue'
            ])

            for item in sales_list:
                writer.writerow([
                    item['period'],
                    item['orders_count'],
                    item['revenue']
                ])

            writer.writerow([])
            writer.writerow([
                'Total Revenue',
                str(total_revenue)
            ])
            writer.writerow([
                'Total Orders',
                total_orders
            ])
            writer.writerow([
                'Delivered Orders',
                delivered_orders
            ])
            writer.writerow([
                'Cancelled Orders',
                cancelled_orders
            ])

            return response

        return Response({
            'total_revenue': str(total_revenue),
            'total_orders': total_orders,
            'revenue_orders': (
                revenue_summary['paid_order_count'] or 0
            ),
            'pending_orders': pending_orders,
            'delivered_orders': delivered_orders,
            'cancelled_orders': cancelled_orders,
            'period': period,
            'sales': sales_list
        })


# ADMIN STORE SETTINGS


class AdminStoreSettingsView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        store, created = StoreSettings.objects.get_or_create(pk=1)
        user = request.user

        return Response({
            'store': {
                'store_name': store.store_name,
                'store_email': store.store_email,
                'store_phone': store.store_phone,
                'store_address': store.store_address,
                'currency': store.currency,
                'low_stock_threshold': store.low_stock_threshold
            },
            'admin': {
                'username': user.username,
                'first_name': user.first_name,
                'last_name': user.last_name,
                'email': user.email
            }
        })

    def put(self, request):
        store, created = StoreSettings.objects.get_or_create(pk=1)

        store_data = request.data.get('store', {})
        admin_data = request.data.get('admin', {})

        if not isinstance(store_data, dict):
            return Response(
                {'error': 'Store details must be an object.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not isinstance(admin_data, dict):
            return Response(
                {'error': 'Admin details must be an object.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        store_fields = [
            'store_name',
            'store_email',
            'store_phone',
            'store_address',
            'currency',
            'low_stock_threshold'
        ]

        # Update store only when store details are provided
        if any(field in store_data for field in store_fields):
            for field in store_fields:
                if field in store_data:
                    setattr(store, field, store_data[field])

            try:
                store.full_clean()
                store.save()
            except Exception as error:
                return Response(
                    {'error': str(error)},
                    status=status.HTTP_400_BAD_REQUEST
                )

        user = request.user
        admin_fields = ['first_name', 'last_name', 'email']
        changed_fields = []

        for field in admin_fields:
            if field in admin_data:
                setattr(user, field, admin_data[field])
                changed_fields.append(field)

        if changed_fields:
            user.save(update_fields=changed_fields)

        return Response({
            'message': 'Profile updated successfully.',
            'admin': {
                'username': user.username,
                'first_name': user.first_name,
                'last_name': user.last_name,
                'email': user.email
            }
        })



    def post(self, request):
        profile, created = UserProfile.objects.get_or_create(
            user=request.user
        )

        photo = request.FILES.get('profile_image')

        if not photo:
            return Response(
                {'error': 'Please select a photo.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if photo.size > 5 * 1024 * 1024:
            return Response(
                {'error': 'Image size must not exceed 5 MB.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not photo.content_type.startswith('image/'):
            return Response(
                {'error': 'Please upload a valid image.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        old_photo = profile.profile_image
        old_photo_name = old_photo.name if old_photo else None

        profile.profile_image = photo
        profile.save()

        if old_photo_name and old_photo_name != profile.profile_image.name:
            old_photo.storage.delete(old_photo_name)

        return Response({
            'message': 'Profile photo uploaded successfully.',
            'profile_image': request.build_absolute_uri(
                profile.profile_image.url
            )
        })
