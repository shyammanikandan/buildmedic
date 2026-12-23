# 0010: Keep webhook jobs in memory

**Decision:** webhook runs are handled in the background of the same process. The delivery IDs we've already seen are kept in a `Set` in memory.

**Why:** GitHub needs a quick reply, and the same delivery shouldn't be handled twice. The app runs as one instance with low traffic, so memory is enough for both.

**Other option:** a queue and a database. We gave up surviving a restart, which loses running jobs and the remembered IDs. They weren't chosen because they are more to set up and run than one instance with low traffic needs.
