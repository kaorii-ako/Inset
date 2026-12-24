# Security

## Report a problem

Please report security problems in private, not in a public issue.

1. Open the [Security page of the Inset releases repository](https://github.com/kaorii-ako/inset-releases/security).
2. Press "Report a vulnerability". Only the maintainer can see what you write.

Say what you did, what happened, which version you used and what an attacker could gain. Do not include real passwords or other people's data. Inset is made by one person, so there is no promised reply time and no reward.

## Which versions get fixes

Only the newest version. Inset checks for signed updates once a day unless you turn that off, and it warns you when it is more than 30 days old.

## What has been reviewed

No outside expert has reviewed Inset. The reviews so far were done by AI agents working for the maintainer, and every serious finding was fixed with a test. That is not the same as an independent audit. Do not rely on Inset where a mistake would be dangerous.

## What Inset tries to protect

- Web pages run in the Chromium sandbox, apart from Inset's own interface.
- Updates install only when they are signed with the Inset key, match the signed checksum and are newer than the version you have.
- Saved passwords are encrypted with the system keyring. They are filled only after you choose one, and only on the exact site.
- The agent's requests are held in code, outside the model. A page can mislead the model, but it still needs your approval to pay, send, post, delete or share your details.

## What it cannot protect against

- Other programs running under your user account. They can read Inset's files and use your keyring.
- An approval you give by mistake. Read the card before you agree.
- A page that hides your details in a form Inset does not recognise and sends them to a site it had already contacted. Inset checks plain, reversed, hashed and commonly encoded forms, not every possible one.
- Name lookups that a page asks the browser to do ahead of time. They do not pass Inset's request check, so a hostile script could hide a detail in a host name.
- Links that change something but look ordinary. Inset asks when the words or the address suggest a change.
- Mistakes by the model, in the agent and in answers about a page.
