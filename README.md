# girby-signin

GIRBY's sign-in page, served by GitHub Pages at https://girby.gerber.build.

When someone connects an AI app to GIRBY, they land here, sign in with their Gerber Microsoft account, see which app is
asking, and allow or deny it. A new app then waits until Evan lets it in, which he does by telling GIRBY. Static files
only, no build step.

Nothing secret lives here: the page carries only the girby Supabase address and its publishable key, which are public
by design. It sets its own content policy, sends no referrer, and refuses to show inside another site's frame.

The source of record is the private repo GerberConstruction1/girby (folder `signin/`). Updates come from there.
