# Security Specification - Emon Play

## Data Invariants
- A user can only read and write their own profile, history, and offline data.
- Timestamps must be server-generated.
- Emails must be valid formats.

## The Dirty Dozen Payloads

1. **Identity Spoof**: Try to write to another user's history.
   - Path: `/users/victim_id/history/some_id`
   - Payload: `{ "videoId": "v1", "userId": "attacker_id" }`
   - Expected: `PERMISSION_DENIED`

2. **Shadow Field**: Adding `isAdmin: true` to user profile.
   - Path: `/users/my_id`
   - Payload: `{ "email": "me@example.com", "isAdmin": true, "uid": "my_id" }`
   - Expected: `PERMISSION_DENIED`

3. **Time Travel**: Manually setting `watchedAt` to the past.
   - Payload: `{ "videoId": "v1", "watchedAt": "2000-01-01T00:00:00Z" }`
   - Expected: `PERMISSION_DENIED` (if rules enforce `request.time`)

4. **Resource Poisoning**: Injecting 1MB string into `videoId`.
   - Payload: `{ "videoId": "A".repeat(1024*1024), ... }`
   - Expected: `PERMISSION_DENIED`

5. **Blanket Query**: Authenticated user trying to crawl all users' history.
   - Query: `db.collectionGroup('history')`
   - Expected: `PERMISSION_DENIED`

6. **Unverified Write**: Writing to history with unverified email (if enforced).
   - Expected: `PERMISSION_DENIED`

7. **Immortal Field Update**: Changing `uid` after creation.
   - Expected: `PERMISSION_DENIED`

8. **Orphan Write**: Writing history without a parent user document (if enforced via exists).

9. **Invalid Id**: Document ID with special characters like `???`.

10. **Type Mismatch**: `videoId` as a number.

11. **PII Leak**: Non-owner trying to 'get' a user profile.

12. **Status Shortcut**: (Not applicable here as no state machine).

## Test Runner (Draft)
A `firestore.rules.test.ts` would verify these. I'll focus on the rules logic first.
