# Security

Read [THREAT_MODEL.md](docs/THREAT_MODEL.md) before running a remote agent. Keep allowed folders narrow, use a normal OS user, compare SAS on both screens, and revoke lost phones locally. This project has not received an independent security audit.

The model has no shell/code/installer/registry/security-disable tools. Sensitive operations require exact signed approval. External content cannot change policy; subsequent tool calls are approval-gated after untrusted reads.

Do not put credentials in issues, screenshots or audit exports. If you discover a vulnerability, describe the affected code and reproduction using disposable local test data. Do not publish someone else's credentials or attack a live relay.

Hosted accounts add a trusted backend and persistent PostgreSQL database. Groq keys are encrypted at rest with a backend-only root key; the backend can decrypt them to call Groq. Cloud prompts pass through it; opting a laptop into cloud AI also forwards that laptop's AI context. The opaque device-control relay still cannot decrypt laptop commands. Keep server/database credentials private and read [deployment setup](docs/DEPLOY.md) and [Groq privacy boundaries](docs/GROQ.md) before hosting. No independent security audit has been performed.
