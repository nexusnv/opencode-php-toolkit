---
name: php-review
description: Review PHP code for correctness, security, and style
---

Review $ARGUMENTS for bugs, security issues, and style.

Use the php-reviewer lens: severity-ordered findings with file:line, PHPStan/Psalm rule that would catch each, top 3 fixes + exact verify commands. Do not edit; report only. If no target given, review staged/uncommitted PHP changes.
