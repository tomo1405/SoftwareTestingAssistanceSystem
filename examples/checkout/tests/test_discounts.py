from checkout.discounts import discounted_total


def test_unknown_promo_code_keeps_subtotal():
    assert discounted_total(2000, "UNKNOWN") == 2000
