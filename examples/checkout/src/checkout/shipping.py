"""Shipping prices in cents."""


def shipping_cost(subtotal: int, *, express: bool = False) -> int:
    """Return shipping for a non-negative subtotal in cents."""
    if subtotal < 0:
        raise ValueError("Subtotal must be non-negative")
    if express:
        return 1200
    if subtotal >= 5000:
        return 0
    return 500
