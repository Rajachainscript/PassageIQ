# DocuMind AI — Firestore Security Specification

## Data Invariants
1. **Strict Tenant & Owner Isolation**: Every user profile (`/users/{userId}`) is strictly readable and writable only by `request.auth.uid == userId`. Every workspace (`/workspaces/{workspaceId}`) and all of its subcollections enforce `resource.data.ownerId == request.auth.uid` on reads/list/update/delete, and `request.resource.data.ownerId == request.auth.uid` on create. Parent workspace existence and ownership are verified using `get()` for nested subcollections.
2. **Email Verification Required**: All authenticated mutations and private reads require `request.auth.token.email_verified == true`.
3. **Immutable Ownership & Identity Fields**: `uid`, `id`, `ownerId`, and `createdAt` cannot be modified after creation.
4. **Server-Derived / Validated Timestamps**: `createdAt` and `updatedAt` are stored as Firestore `timestamp` (via `serverTimestamp()`) or bounded ISO strings? **We use Firestore native `request.time` (`timestamp`)** in rules so clients cannot spoof creation/update times (`createdAt == request.time` on create, `updatedAt == request.time` on create/update).
5. **Bounded Payload & Schema Strictness**: Every collection validates allowed keys (`hasOnly`), required keys (`hasAll`), update delta (`affectedKeys().hasOnly(...)`), string lengths, numeric ranges, enum values, and array sizes (`<= 256` for embedding vectors, `<= 20` for citations/messages/document lists, `<= 10` for stages/collectionIds).
6. **Default Deny**: Any unmatched path is denied read and write access.

## The "Dirty Dozen" Attack Vectors Tested
1. Unauthenticated read/list on `/users/{uid}` or `/workspaces/{wid}` → DENIED.
2. Cross-tenant read/list/update/delete of another user's workspace or document → DENIED.
3. Unverified email user attempting to create a workspace or document → DENIED.
4. Client attempting to inject arbitrary fields (`isAdmin: true`, `__proto__`) on create or update → DENIED.
5. Client attempting to reassign `ownerId` or `createdAt` on update → DENIED.
6. Client submitting oversized string payload (> 80KB page text, > 4KB chunk text, > 200 char name) → DENIED.
7. Client submitting invalid enum status (`status: "hacked"`) or invalid `fileType` → DENIED.
8. Client submitting oversized embedding vector (> 256 dimensions) → DENIED.
9. Client submitting negative `sizeBytes`, `totalPages`, `tokensUsed`, or `progressPct > 100` → DENIED.
10. Client submitting malformed document ID (path traversal, > 128 chars, invalid chars) → DENIED.
11. Unscoped `list` query against `/workspaces` or subcollections without matching `ownerId` → DENIED.
12. Creating a child document inside a non-existent or foreign workspace → DENIED.
