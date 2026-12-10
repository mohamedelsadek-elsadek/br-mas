# What needs Mohamed's access, in one list
Nothing here has been done. Each item says what it unblocks.

## 1. The deployed rules text (read-only)
Console → project → Realtime Database → Security Rules. Copy the text exactly.
Unblocks: knowing whether reads are open today, and producing a merged ruleset that only adds rules.

## 2. Email/Password sign-in enabled, and one pilot user
Enable the provider, create one test user, set custom claims `role` and `farm` on it.
Unblocks: the first real sign-in test on a pilot device, before any bulk user creation.

## 3. A way to set custom claims for the existing users
Either Admin SDK access for a one-time script, or a maintainer who runs it.
Unblocks: the claims table becoming real claims. The table itself is prepared offline from a backup.

## 4. Approval to write the migrated rows into a new root
A one-time write of `erp2` from a verified backup, at a chosen quiet time.
Unblocks: the cutover. The old `erp` stays untouched.

## 5. Approval to deploy the merged rules
After the emulator run and after the owner reads the exact changed-path list.
Unblocks: closing public access and enforcing farm isolation.

## 6. Approval to release the changed client file
Unblocks: devices actually using per-farm reads and per-row writes.

## 7. One pilot farm and one device
Synthetic or low-risk data, one device, one manager account.
Unblocks: proving the whole path on a real device without touching production data.

## Not requested
No user records, no password lists, no exports sent through chat. Any backup the owner makes stays with him.
