import pytest

from apps.relay.app.pairing import Pairing
from apps.relay.app.ratelimit import RateLimiter


def test_codes_single_use_expire_and_replace():
    pairs = Pairing()
    first = pairs.create("laptop")
    assert len(first) == 6
    pairs.join(first, "phone")
    with pytest.raises(ValueError):
        pairs.join(first, "other")
    second = pairs.create("laptop")
    assert first not in pairs.codes
    pairs.codes[second].expires = 0
    with pytest.raises(ValueError):
        pairs.join(second, "phone")


def test_five_attempts_and_bounded_memory():
    rate = RateLimiter(5, 120, capacity=2)
    assert all(rate.allow("ip") for _ in range(5))
    assert not rate.allow("ip")
    rate.allow("b")
    rate.allow("c")
    assert len(rate.entries) == 2
