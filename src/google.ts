import * as oauth from "oauth4webapi";
import { z } from "zod";
import {
  createExport,
  ownerKey,
  type ExportOptions,
  type ExportRoute,
  type Owner,
} from "./export-job.js";
import { ensure, ExaError, MAX_BYTES, sha } from "./contracts.js";

const google = {
  issuer: "https://accounts.google.com",
  authorization_endpoint: "https://accounts.google.com/o/oauth2/v2/auth",
  token_endpoint: "https://oauth2.googleapis.com/token",
  jwks_uri: "https://www.googleapis.com/oauth2/v3/certs",
};
const scope = "https://www.googleapis.com/auth/contacts.readonly";
const fields =
  "names,emailAddresses,phoneNumbers,addresses,organizations,birthdays,userDefined";
const contacts = z.object({
  connections: z
    .array(z.object({ resourceName: z.string().min(1) }).passthrough())
    .optional(),
  nextPageToken: z.string().min(1).max(4096).optional(),
  totalItems: z.number().int().nonnegative().optional(),
});

export interface GoogleContactsOptions extends Pick<
  ExportOptions,
  "owner" | "recovery" | "sandbox" | "account"
> {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

async function readContacts(response: Response) {
  ensure(
    response.body &&
      response.headers.get("content-type")?.split(";")[0]?.trim() ===
        "application/json",
    "invalid-page",
  );
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    ensure(size <= MAX_BYTES, "capture-limit");
    chunks.push(chunk);
  }
  const page = contacts.safeParse(
    JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)),
    ),
  );
  ensure(
    page.success && (page.data.connections || page.data.totalItems === 0),
    "invalid-page",
  );
  return page.data;
}

function retryDelay(value: string | null) {
  if (value === null) return undefined;
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? Math.max(0, ms - Date.now()) : undefined;
}

/** One instance per authenticated owner and job. Only expose job.agent to a model. */
export function googleContacts(options: GoogleContactsOptions) {
  const owner = ownerKey(options.owner);
  const { clientId, clientSecret, redirectUri } = options;
  const redirect = new URL(redirectUri);
  ensure(
    clientId &&
      clientSecret &&
      !redirect.username &&
      !redirect.password &&
      !redirect.search &&
      !redirect.hash &&
      (redirect.protocol === "https:" ||
        (redirect.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(redirect.hostname))),
    "invalid-oauth-config",
  );
  const client = { client_id: clientId, id_token_signed_response_alg: "RS256" };
  let pending:
    | {
        state: string;
        nonce: string;
        verifier: string;
        expires: number;
        session: string;
      }
    | undefined;
  let token: { account: string; access: string; expires: number } | undefined;
  let denied = false;
  let exchanging = false;
  const closed = new AbortController();
  const route: ExportRoute = {
    kind: "api",
    close() {
      closed.abort();
      token = undefined;
      pending = undefined;
    },
    async read({ cursor, signal, verifyAccount }) {
      if (denied) return { type: "denied" };
      if (!token || token.expires <= Date.now()) {
        token = undefined;
        return { type: "owner", action: "sign-in" };
      }
      const { account, access } = token;
      verifyAccount(account);
      const endpoint = new URL(
        "https://people.googleapis.com/v1/people/me/connections",
      );
      endpoint.searchParams.set("personFields", fields);
      endpoint.searchParams.set("pageSize", "500");
      if (cursor !== null) endpoint.searchParams.set("pageToken", cursor);
      const response = await fetch(endpoint, {
        headers: { Authorization: "Bearer " + access },
        redirect: "manual",
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      }).catch(() => null);
      if (!response) return { type: "retry" };
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status === 401) {
          token = undefined;
          return { type: "owner", action: "sign-in" };
        }
        if (response.status === 403) return { type: "denied" };
        if (response.status === 429 || response.status >= 500)
          return {
            type: "retry",
            afterMs: retryDelay(response.headers.get("retry-after")),
          };
        throw new ExaError("invalid-page");
      }
      const page = await readContacts(response);
      return {
        type: "page",
        account,
        format: "json",
        body: JSON.stringify(page.connections ?? []),
        next: page.nextPageToken ?? null,
        total: page.totalItems,
      };
    },
  };
  const job = createExport({
    owner: options.owner,
    source: "google.contacts",
    recipe: { id: "resourceName" },
    routes: [route],
    account: options.account,
    recovery: options.recovery,
    sandbox: options.sandbox,
  });
  function check(actor: Owner, session: string) {
    ensure(
      ownerKey(actor) === owner &&
        typeof session === "string" &&
        session.length > 0,
      "wrong-owner",
    );
    ensure(
      !closed.signal.aborted &&
        !exchanging &&
        job.agent.status().phase === "needs-owner",
      "not-awaiting-owner",
    );
  }
  return {
    ...job,
    async authorize(actor: Owner, session: string) {
      check(actor, session);
      const state = oauth.generateRandomState(),
        nonce = oauth.generateRandomNonce(),
        verifier = oauth.generateRandomCodeVerifier();
      const challenge = await oauth.calculatePKCECodeChallenge(verifier);
      check(actor, session);
      pending = {
        state,
        nonce,
        verifier,
        expires: Date.now() + 600000,
        session: sha(session),
      };
      const url = new URL(google.authorization_endpoint);
      url.search = new URLSearchParams({
        client_id: clientId,
        response_type: "code",
        redirect_uri: redirectUri,
        scope: "openid " + scope,
        state,
        nonce,
        code_challenge: challenge,
        code_challenge_method: "S256",
        prompt: "select_account",
      }).toString();
      return url;
    },
    async callback(actor: Owner, session: string, url: URL) {
      check(actor, session);
      const current = pending;
      ensure(
        current &&
          current.session === sha(session) &&
          current.expires > Date.now() &&
          url.origin === redirect.origin &&
          url.pathname === redirect.pathname &&
          !url.hash &&
          !url.username &&
          !url.password &&
          url.searchParams.getAll("state").length === 1 &&
          url.searchParams.get("state") === current.state,
        "invalid-callback",
      );
      pending = undefined;
      exchanging = true;
      try {
        const params = oauth.validateAuthResponse(
          google,
          client,
          url,
          current.state,
        );
        const signal = AbortSignal.any([
          closed.signal,
          AbortSignal.timeout(20000),
        ]);
        const response = await oauth.authorizationCodeGrantRequest(
          google,
          client,
          oauth.ClientSecretPost(clientSecret),
          params,
          redirectUri,
          current.verifier,
          { signal },
        );
        const data = await oauth.processAuthorizationCodeResponse(
          google,
          client,
          response,
          { expectedNonce: current.nonce, requireIdToken: true },
        );
        await oauth.validateApplicationLevelSignature(google, response, {
          signal,
        });
        const sub = oauth.getValidatedIdTokenClaims(data)?.sub;
        ensure(
          sub && data.token_type === "bearer" && !signal.aborted,
          "invalid-token",
        );
        if (!data.scope?.split(" ").includes(scope)) denied = true;
        else
          token = {
            account: sub,
            access: data.access_token,
            expires: Date.now() + 1000 * (data.expires_in ?? 3600),
          };
      } catch (error) {
        if (
          error instanceof oauth.AuthorizationResponseError &&
          error.error === "access_denied"
        )
          denied = true;
        else throw new ExaError("authorization-failed");
      } finally {
        exchanging = false;
      }
      return job.resume(actor);
    },
  };
}
