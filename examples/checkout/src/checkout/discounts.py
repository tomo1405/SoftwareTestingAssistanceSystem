"""Discount rules for a checkout subtotal."""


def discounted_total(subtotal: int, code: str) -> int:
    """Apply an optional promo code and return the total in cents."""
    if subtotal < 0:
        raise ValueError("Subtotal must be non-negative")
    if code == "SAVE10":
        return subtotal - subtotal // 10
    if code == "TAKE5":
        return max(0, subtotal - 500)
    return subtotal
