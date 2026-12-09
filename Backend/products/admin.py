
from django.contrib import admin, messages
from django.db import transaction
from .models import Category, Product, ProductImage, Order, OrderItem


admin.site.register(Category)
admin.site.register(ProductImage)
admin.site.register(OrderItem)


# INVENTORY MANAGEMENT

class StockLevelFilter(admin.SimpleListFilter):
    title = 'Stock level'
    parameter_name = 'stock_level'

    def lookups(self, request, model_admin):
        return [
            ('low', 'Low stock (5 or less)'),
            ('available', 'Available stock'),
            ('out', 'Out of stock'),
        ]

    def queryset(self, request, queryset):
        if self.value() == 'low':
            return queryset.filter(stock__lte=5)

        if self.value() == 'available':
            return queryset.filter(stock__gt=5)

        if self.value() == 'out':
            return queryset.filter(stock=0)

        return queryset


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):

    list_display = (
        'id',
        'name',
        'category',
        'price',
        'stock',
        'stock_status',
        'is_published',
        'is_deleted',
    )

    list_filter = (
        StockLevelFilter,
        'category',
        'is_published',
        'is_deleted',
    )

    search_fields = (
        'name',
        'description',
        'category__name',
    )

    list_editable = (
        'stock',
        'is_published',
    )

    ordering = ('name',)
    list_per_page = 20

    @admin.display(description='Stock Status')
    def stock_status(self, obj):
        if obj.stock == 0:
            return 'Out of Stock'

        if obj.stock <= 5:
            return 'Low Stock'

        return 'In Stock'


# ORDER MANAGEMENT

@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):

    list_display = (
        'id',
        'user',
        'customer_email',
        'status',
        'payment_method',
        'return_requested',
        'return_status',
        'return_stock_restored',
        'total_amount',
        'created_at',
    )

    list_filter = (
        'status',
        'payment_method',
        'return_requested',
        'return_status',
        'return_stock_restored',
        'created_at',
    )

    search_fields = (
        'user__username',
        'user__email',
        'user__first_name',
        'user__last_name',
    )

    readonly_fields = (
        'return_reason',
        'cancellation_reason',
    )

    ordering = ('-created_at',)
    date_hierarchy = 'created_at'
    list_per_page = 20
    list_select_related = ('user', 'address')

    actions = [
        'approve_returns',
        'reject_returns',
        'complete_returns',
    ]

    @admin.display(description='Customer Email')
    def customer_email(self, obj):
        return obj.user.email

    @admin.action(description='Approve selected return requests')
    def approve_returns(self, request, queryset):
        updated = 0

        for order_id in queryset.values_list('id', flat=True):
            with transaction.atomic():
                order = Order.objects.select_for_update().filter(
                    id=order_id,
                    return_requested=True,
                    return_status='Requested'
                ).first()

                if order:
                    order.return_status = 'Approved'
                    order.save(update_fields=['return_status'])
                    updated += 1

        self.message_user(
            request,
            f'{updated} return request(s) approved.',
            messages.SUCCESS
        )

    @admin.action(description='Reject selected return requests')
    def reject_returns(self, request, queryset):
        updated = 0

        for order_id in queryset.values_list('id', flat=True):
            with transaction.atomic():
                order = Order.objects.select_for_update().filter(
                    id=order_id,
                    return_requested=True,
                    return_status='Requested'
                ).first()

                if order:
                    order.return_status = 'Rejected'
                    order.save(update_fields=['return_status'])
                    updated += 1

        self.message_user(
            request,
            f'{updated} return request(s) rejected.',
            messages.SUCCESS
        )

    @admin.action(description='Complete approved returns and restore stock')
    def complete_returns(self, request, queryset):
        restored = 0

        for order_id in queryset.values_list('id', flat=True):
            with transaction.atomic():
                order = Order.objects.select_for_update().filter(
                    id=order_id,
                    return_requested=True,
                    return_status='Approved',
                    return_stock_restored=False
                ).first()

                if not order:
                    continue

                for item in order.items.all():
                    product = Product.objects.select_for_update().get(
                        id=item.product_id
                    )

                    product.stock += item.quantity
                    product.save(update_fields=['stock'])

                order.return_stock_restored = True
                order.save(update_fields=['return_stock_restored'])
                restored += 1

        self.message_user(
            request,
            f'Stock restored for {restored} completed return(s).',
            messages.SUCCESS
        )
