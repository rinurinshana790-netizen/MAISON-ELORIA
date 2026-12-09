from rest_framework import serializers
from .models import Category, Product, ProductImage, Order, OrderItem, Coupon, ProductReview, Offer,ProductVariant
from accounts.models import Address
import json

class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = '__all__'
class ProductImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductImage
        fields ='__all__'

class ProductVariantSerializer(serializers.ModelSerializer):

    class Meta:
        model = ProductVariant
        fields = [
            'id',
            'size',
            'price',
            'stock',
            'is_active'
        ]
class ProductSerializer(serializers.ModelSerializer):
    images = ProductImageSerializer(many=True, read_only=True)
    variants = ProductVariantSerializer(many=True, read_only=True)
    category = CategorySerializer(read_only=True)
    active_offer = serializers.SerializerMethodField()
    discounted_price = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = '__all__'

    def get_active_offer(self, obj):
        from django.utils import timezone

        now = timezone.now()

        offer = obj.offers.filter(
            is_active=True,
            valid_from__lte=now,
            valid_until__gt=now
        ).order_by('-discount_value').first()

        if not offer:
            return None

        return {
            'id': offer.id,
            'name': offer.name,
            'discount_type': offer.discount_type,
            'discount_value': str(offer.discount_value),
        }

    def get_discounted_price(self, obj):
        from django.utils import timezone
        from decimal import Decimal

        now = timezone.now()

        offer = obj.offers.filter(
            is_active=True,
            valid_from__lte=now,
            valid_until__gt=now
        ).order_by('-discount_value').first()

        if not offer:
            return str(obj.price)

        discount = Decimal(str(offer.discount_value))

        if offer.discount_type == 'Percentage':
            price = obj.price - (obj.price * discount / Decimal('100'))
        else:
            price = obj.price - discount

        return str(max(price, Decimal('0')))


class OrderAddressSerializer(serializers.ModelSerializer):
    class Meta:
        model = Address
        fields = [
            'label',
            'full_name',
            'phone_number',
            'line1',
            'line2',
            'city',
            'state',
            'postal_code',
            'country',
        ]
class OrderItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(
        source='product.name',
        read_only=True,
        allow_null=True
    )

    product_images = ProductImageSerializer(
        source='product.images',
        many=True,
        read_only=True
    )

    class Meta:
        model = OrderItem
        fields = [
            'product',
            'product_name',
            'variant',
            'variant_size',
            'unit_price',
            'quantity',
            'product_images',
        ]

class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    address = OrderAddressSerializer(read_only=True)

    class Meta:
        model = Order
        fields = [
            'id',
            'address',
            'total_amount',
            'status',
            'payment_method',
            'payment_status',
            'created_at',
            'items',
            'cancellation_reason',
            'return_reason',
            'return_requested',
            'return_status',
            'subtotal',
            'shipping_charge',
            'tax_amount',
            'discount_amount',
            'coupon',
        ]

        read_only_fields = [
            'id',
            'total_amount',
            'status',
            'payment_status',
            'created_at',
            'cancellation_reason',
            'return_reason',
            'return_requested',
            'return_status',
            'subtotal',
            'shipping_charge',
            'tax_amount',
        ]



        


class AdminProductSerializer(serializers.ModelSerializer):
    images = ProductImageSerializer(many=True, read_only=True)
    variants = ProductVariantSerializer(many=True)

    def to_internal_value(self, data):
        variants = data.get('variants')

        if isinstance(variants, str):
            try:
                variants = json.loads(variants)
            except json.JSONDecodeError:
                raise serializers.ValidationError({
                    'variants': 'Invalid variants data.'
                })

            if hasattr(data, 'dict'):
                data = data.dict()
            else:
                data = dict(data)

            data['variants'] = variants

        return super().to_internal_value(data)

    class Meta:
        model = Product
        fields = [
            'id',
            'name',
            'description',
            'price',
            'category',
            'stock',
            'is_published',
            'is_deleted',
            'created_at',
            'updated_at',
            'images',
            'variants',
        ]

        read_only_fields = [
            'id',
            'is_deleted',
            'created_at',
            'updated_at',
        ]

    def create(self, validated_data):
        variants_data = validated_data.pop('variants', [])
        product = Product.objects.create(**validated_data)

        for variant_data in variants_data:
            ProductVariant.objects.create(
                product=product,
                **variant_data
            )

        return product

    def update(self, instance, validated_data):
        variants_data = validated_data.pop('variants', None)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        instance.save()

        if variants_data is not None:
            for variant_data in variants_data:
                ProductVariant.objects.update_or_create(
                    product=instance,
                    size=variant_data['size'],
                    defaults={
                        'price': variant_data['price'],
                        'stock': variant_data['stock'],
                        'is_active': variant_data.get('is_active', True),
                    }
                )

        return instance
class AdminOrderSerializer(serializers.ModelSerializer):
    user = serializers.StringRelatedField(read_only=True)
    user_email = serializers.EmailField(
    source='user.email',
    read_only=True
)
    address = serializers.StringRelatedField(read_only=True)
    items = OrderItemSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = [
            'id',
            'user',
            'address',
            'user_email',
            'total_amount',
            'subtotal',
            'discount_amount',
            'shipping_charge',
            'tax_amount',
            'payment_method',
            'payment_status',
            'status',
            'created_at',
            'items',
            'cancellation_reason',
            'return_reason',
            'return_requested',
            'return_status',
        ]
        read_only_fields = fields

class CouponSerializer(serializers.ModelSerializer):

    class Meta:
        model = Coupon
        fields = [
            'id',
            'code',
            'discount_type',
            'discount_value',
            'minimum_order_amount',
            'maximum_discount',
            'valid_from',
            'valid_until',
            'usage_limit',
            'used_count',
            'is_active',
            'created_at',
        ]

        read_only_fields = [
            'id',
            'used_count',
            'created_at',
        ]

    def validate_code(self, value):
        return value.strip().upper()

    def validate(self, data):
        discount_type = data.get(
            'discount_type',
            getattr(self.instance, 'discount_type', 'Percentage')
        )

        discount_value = data.get(
            'discount_value',
            getattr(self.instance, 'discount_value', 0)
        )

        if discount_value <= 0:
            raise serializers.ValidationError(
                'Discount value must be greater than zero.'
            )

        if discount_type == 'Percentage' and discount_value > 100:
            raise serializers.ValidationError(
                'Percentage discount cannot exceed 100%.'
            )

        valid_from = data.get(
            'valid_from',
            getattr(self.instance, 'valid_from', None)
        )

        valid_until = data.get(
            'valid_until',
            getattr(self.instance, 'valid_until', None)
        )

        if valid_from and valid_until and valid_until <= valid_from:
            raise serializers.ValidationError(
                'Valid until must be after valid from.'
            )

        return data
class ProductReviewSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(
        source='user.username',
        read_only=True
    )

    class Meta:
        model = ProductReview
        fields = [
            'id',
            'product',
            'user',
            'user_name',
            'rating',
            'review',
            'created_at',
            'updated_at',
        ]

        read_only_fields = [
            'id',
            'product',
            'user',
            'user_name',
            'created_at',
            'updated_at',
        ]

    def validate_rating(self, value):
        if value < 1 or value > 5:
            raise serializers.ValidationError(
                'Rating must be between 1 and 5.'
            )
        return value

    def validate_review(self, value):
        if not value.strip():
            raise serializers.ValidationError(
                'Review cannot be empty.'
            )
        return value.strip()

class OfferSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(
        source='product.name',
        read_only=True
    )

    class Meta:
        model = Offer
        fields = [
            'id',
            'name',
            'product',
            'product_name',
            'discount_type',
            'discount_value',
            'valid_from',
            'valid_until',
            'is_active',
            'created_at',
        ]

        read_only_fields = [
            'id',
            'product_name',
            'created_at',
        ]

    def validate(self, data):
        discount_type = data.get(
            'discount_type',
            getattr(self.instance, 'discount_type', 'Percentage')
        )

        discount_value = data.get(
            'discount_value',
            getattr(self.instance, 'discount_value', 0)
        )

        if discount_value <= 0:
            raise serializers.ValidationError(
                'Discount must be greater than zero.'
            )

        if discount_type == 'Percentage' and discount_value > 100:
            raise serializers.ValidationError(
                'Percentage discount cannot exceed 100%.'
            )

        valid_from = data.get(
            'valid_from',
            getattr(self.instance, 'valid_from', None)
        )

        valid_until = data.get(
            'valid_until',
            getattr(self.instance, 'valid_until', None)
        )

        if valid_from and valid_until and valid_until <= valid_from:
            raise serializers.ValidationError(
                'Valid until must be after valid from.'
            )

        return data
