# GitHub workflow startup incident — 10 November 2026

The approved-audio source `80c20f9541b7e5fecb1fe0d9b8522eaaf6c5a8b6` passed GitHub CI in run42670971840. The later controller-preparation head `a3242aa2dd017ae9deaf615af1cfaacc4a91247b` failed workflow startup in run42671926202, including one bounded rerun. Both attempts created zero jobs and no job logs/check runs.

The user copied the run-page annotation:

> Internal server error. Correlation ID: df8cde78-0c3f-4407-b5e0-8e144eeb64ba

This is a reported GitHub workflow-initialization error; do not label it an application test failure, invalid YAML, exhausted minutes or a billing issue without further evidence. The workflow blob is identical at both source heads (`78c013e10befc32134a705b4d3dc05c96333349c`). PR33 was mergeable against unchanged main `36100423d4b3a17069504c90ff5d4cc43595f05b`; repository Actions remained enabled. No spending limit, authentication scope, repository visibility or required-check setting was changed to work around this incident.

Local approved-audio/build checks and the source-pinned Metal matrix remain evidence for their stated source and scope. Controller fixes passed12 CPU tests separately. Neither these local checks nor the older successful run establish that every later head passed hosted CI. The next substantive map-fix checkpoint should receive a fresh normal CI run; avoid repeated unchanged retries.
