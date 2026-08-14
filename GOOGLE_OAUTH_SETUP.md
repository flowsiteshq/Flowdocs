# Google OAuth Setup Progress

Flowdocs is being configured under the Google account `help@flow-sites.com` in the Google Cloud project **My First Project** (`kinetic-fire-504922-t2`). The Google Auth Platform branding flow now has **Flowdocs** as the application name, `help@flow-sites.com` as the support contact, and an **External** audience so customer Google accounts can sign in during the app's testing phase.

The same address has been set as the Google Auth Platform contact email for service notices. The consent setup is proceeding to its final confirmation step.

The browser session later expired before the consent configuration was created. After reauthentication as `help@flow-sites.com`, the Google console returned to the still-uncreated branding form. The Flowdocs app name has been restored and the support-contact selector reopened; the remaining consent steps must be completed in the active session before a client can be created.

The active session has now restored the Flowdocs app name and user-support contact, and the configuration has progressed again to its audience selection step.

The customer-facing **External** audience has also been reselected in the restored session.

The active configuration has now advanced to contact information, where the Google service-notice email must be entered again before final consent creation.

The contact email has been restored, and the active Google Auth Platform configuration is again at its final policy-consent step.

The active form has retained the Flowdocs configuration choices, including the external audience, and exposes a single unchecked final user-data-policy consent control before creation.

With the user's authorization, the Google API Services User Data Policy consent control has been accepted and the configuration has proceeded beyond the final consent step.

The completed Google Auth Platform configuration was submitted for creation under the active `help@flow-sites.com` session.

Google confirmed that the OAuth configuration was created. The Flowdocs Web OAuth client form is now open and requires the application type, a client name, and the callback URI.

The client type selector confirms a **Web application** option, which is the correct Flowdocs configuration for the server-side authorization-code callback.

The web-client form exposes a name, optional browser JavaScript origins, and required authorized redirect URIs. Flowdocs will use the server callback URI only; no browser origin is required for this authorization-code flow.

The Google console’s client-name field is rendered as the text input with identifier `_0rif_mat-input-1`; it currently contains the default web-client name and is ready to be renamed to Flowdocs Web.

The client has been renamed **Flowdocs Web**, and an authorized redirect-URI field has been added for the Flowdocs server callback.

The authorized redirect URI is set to `https://flowdocs-ogenvwkj.manus.space/api/auth/google/callback`.

The Flowdocs Web client creation request has been submitted in Google Cloud Console. The console is still showing its creation state, so credential details are not yet available to configure in Flowdocs.

The created Flowdocs Web client is enabled and its server callback configuration is confirmed in Google Cloud Console. Google does not allow the original client secret to be viewed again; a replacement secret must be generated through the client settings and placed in Flowdocs’ secure credential configuration.

A second enabled client secret has been generated in Google Cloud Console for Flowdocs. Its value is intentionally not recorded in this project and must be entered through the secure project credential store before the Google OAuth code exchange can be enabled.

The Flowdocs Web client’s configured redirect URI was updated to `https://myflowdoc.com/api/auth/google/callback`, replacing the temporary hosted callback. Google may take several minutes to apply the change; the custom domain must be bound before the callback can complete successfully.

The active Google Cloud client page was rechecked and confirms that `https://myflowdoc.com/api/auth/google/callback` is the only configured authorized redirect URI for Flowdocs Web.

## Custom Domain Status

`myflowdoc.com` currently resolves to a GoDaddy-hosted destination rather than Flowdocs. The GoDaddy domain dashboard redirects to its sign-in page but does not complete the owner session in the managed browser, so the required DNS handoff cannot be performed yet. Until the domain is bound to Flowdocs, Google can start the independent sign-in flow but cannot return the user to the Flowdocs callback.

## Testing Access

The Flowdocs Google OAuth consent configuration is currently in **Testing** status with an **External** audience. Until the Google application is published and any required verification is complete, only listed test users can authorize Flowdocs. `help@flow-sites.com` is configured as the initial test user. The secure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` runtime values and a bound `myflowdoc.com` domain are still required before a live sign-in can be tested.

The intended production callback is:

`https://flowdocs-ogenvwkj.manus.space/api/auth/google/callback`

No OAuth client ID, client secret, token, or other credential is stored in this project file.
