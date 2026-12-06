from checkout.shipping import shipping_cost


def test_standard_shipping_below_free_shipping_threshold():
    assert shipping_cost(4000) == 500
