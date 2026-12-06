# Checkout example

This Python project is a test target for stas. The starter tests cover standard shipping for a subtotal below the free-shipping threshold and the behavior of an unknown promo code.

From this directory, set up the test environment with Python 3.10 or later.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

1. In stas, set **Project** to this directory and **Python executable** to `.venv/bin/python` in this directory.
2. In **Execution**, run the two starter tests. In **Evaluation**, measure coverage and run mutation testing to establish a baseline.
3. In **Generation**, start the model server and select `src/checkout/`, or select both `shipping.py` and `discounts.py`. Review the generated drafts and save them under `tests/`.
4. Run the tests and both evaluations again. Express shipping, the free-shipping boundary, discount codes, and negative subtotals are good cases to check in the generated tests.
