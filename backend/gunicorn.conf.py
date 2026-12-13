import os


bind = "0.0.0.0:" + os.environ.get("PORT", "3000")
workers = 1
worker_class = "sync"
threads = 1
timeout = 60
graceful_timeout = 30
keepalive = 2
max_requests = 250
max_requests_jitter = 25
preload_app = False
# The platform terminates TLS. Gunicorn does not interpret forwarded headers;
# Django production settings explicitly handle the trusted platform header.
forwarded_allow_ips = ""
accesslog = None  # Avoid query strings containing account tokens in request logs.
errorlog = "-"
capture_output = False
