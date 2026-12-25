# Runtime storage readiness

The readiness endpoints check the database and, in production, the private upload directory and the catalog product storage directory. Each storage check creates a randomly named file with restricted permissions, writes and synchronizes it, reads it back, and removes it. Concurrent checks share one operation. Successful results are cached for 15 seconds and failures for two seconds. A stalled operation returns unavailable after three seconds without starting more probes while it is still running.

Set `UPLOAD_READINESS_REQUIRED=true` or `false` to override the production default. Configure `UPLOAD_DIR` and `PRIVATE_STORAGE_PATH` to match the application’s persistent volumes. The catalog check uses the `products` subdirectory. Readiness returns HTTP 503 when a required check fails. The liveness endpoint remains independent.

The container image creates writable directories for its non-root application user. Existing volumes retain their own ownership and permissions. Before deploying, ensure the application user can write to the mounted directories and existing files. The probe checks current read/write access and synchronization. It cannot establish that a volume is persistent or that backups are recoverable.
