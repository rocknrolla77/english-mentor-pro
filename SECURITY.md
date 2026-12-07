# Security

English Mentor Pro runs on loopback for a single local user. It relies on the operating system account and filesystem permissions. Do not expose its port through a public proxy or shared network. Use a separate operating system account or machine for an untrusted user.

Keep SQLite, its sidecar files, profile exports, audio, backups, `.env.local`, and provider credentials private. Gemini secrets use Keychain or a restricted file. Grok uses a server environment variable. The settings API returns presence and consent flags for Grok. Its key stays out of SQLite and logs. Store:false is requested for Grok Responses. Consult provider terms for processing and retention.

Use fictional examples with cloud providers. The app applies consent and obvious secret checks, but those checks cannot identify every sensitive detail. Back up the SQLite database and recordings before migration or restore.

Contact the repository owner privately about a suspected vulnerability. Include the affected version and reproduction conditions with synthetic inputs. Avoid posting credentials or learner data in a public issue.

Before a public release, inspect the manifest, scan the candidate directory and its new Git history, run the dependency and browser checks, and obtain owner approval for publication.

The common cloud switch blocks new Gemini and Grok operations. Provider consent and Grok billing authorization apply separately. Existing Gemini Live sessions are closed in the application. Other open tabs receive a local notification and poll server state. A network-disconnected browser or an already issued provider token is subject to the provider's expiry rules. An in-flight request cannot be recalled.

On POSIX systems newly created data directories use 0700. SQLite and its WAL/SHM, new recordings, and database backups are restricted by file or containing-directory permissions. On Windows use account ACLs. Local data is not encrypted by the app. Local administrators and anyone with access to the OS account can read it.
