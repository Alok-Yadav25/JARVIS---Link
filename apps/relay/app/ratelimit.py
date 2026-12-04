import time
from collections import OrderedDict, deque
from threading import Lock


class RateLimiter:
    def __init__(self, limit=60, window=60, capacity=10000):
        self.limit, self.window, self.capacity = limit, window, capacity
        self.entries = OrderedDict()
        self.lock = Lock()

    def allow(self, key):
        with self.lock:
            return self._allow(key)

    def _allow(self, key):
        now = time.monotonic()
        bucket = self.entries.pop(key, deque())
        while bucket and bucket[0] < now - self.window:
            bucket.popleft()
        self.entries[key] = bucket
        if len(self.entries) > self.capacity:
            self.entries.popitem(last=False)
        if len(bucket) >= self.limit:
            return False
        bucket.append(now)
        return True
