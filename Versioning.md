# Versioning Policy

## Versioning Scheme

We follow semantic versioning (**MAJOR.MINOR.PATCH**):

-   **MAJOR**: Reserved for breaking changes or fundamental shifts in the script's architecture.
-   **MINOR**: Used for significant milestones, new features, or progress confirmed as "good" by the project owner.
-   **PATCH**: Incremented for bug fixes, performance optimizations, and minor refinements.

## Rules

-   **Test Before Increment**: Do not increase the version number until new changes are verified to be working successfully.
-   **Patch Progression**: Standard updates should increment the patch version (e.g., 0.8.2 to 0.8.3).
-   **Sequence Logic**: After version 0.3.9, the next version is 0.3.10, followed by 0.3.11, etc.
-   **Authorization**: Major or Minor jumps (e.g., moving to 0.9.0 or 1.0.0) require explicit instruction or a confirmed major milestone.
-   **History**: This file is for guidelines only. Version history and changelogs should be maintained in `MEMO.md` or a dedicated `CHANGELOG.md`.