// the health check of the container
const response = await fetch(`http://127.0.0.1:${process.env.PORT || 8080}/health`).catch(() => null);
process.exit(response?.ok ? 0 : 1);
