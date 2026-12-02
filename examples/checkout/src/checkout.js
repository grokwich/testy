import { testy, assert } from '@grokwich/testy';

export const MAX_DISCOUNT = 0.5;

export function subtotal(items) {
    return items.reduce((sum, item) => sum + item.price * item.qty, 0);
}

export function applyCoupon(order, coupon) {
    // Precondition with a message template and named values
    testy(coupon.percent > 0 && coupon.percent <= MAX_DISCOUNT)
        .msg("Coupon #{code} must be between 0% and #{max}")
        .with("code", coupon.code)
        .with("max", MAX_DISCOUNT * 100 + "%");

    return { ...order, discount: subtotal(order.items) * coupon.percent };
}

export function placeOrder(order, customer) {
    // Guard expressions short-circuit exactly like JavaScript
    testy(customer && customer.email.includes("@"))
        .msg("A customer with a valid email is required");

    // Invariant: totals must add up (assert stays on in production)
    assert(order.total === subtotal(order.items) - order.discount)
        .msg("Order #{id} total is inconsistent")
        .with("id", order.id);

    // Context arrows read the named values given with .with()
    testy(ctx => ctx.items.length <= ctx.limit)
        .msg("Too many items in order #{id}")
        .with("id", order.id)
        .with("items", order.items)
        .with("limit", 3);

    return { status: "placed", id: order.id };
}
