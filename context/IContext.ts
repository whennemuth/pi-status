import { IContext as ShibSpContext } from 'shibboleth-sp-at-edge';

/**
 * A landscape's context: the `shibboleth-sp-at-edge` construct's settings (stack id, account, region, tags, DNS,
 * origin, Shibboleth) plus this app's own. One file per landscape, `context/<landscape>.context.json`, git-ignored
 * (PLAN.md, A12); `context/example.context.json` holds placeholder values only.
 */
export type IContext = ShibSpContext & {
  /** The landscape's name where landscapes are listed (default: TAGS.Landscape) */
  LABEL?: string;
  /** How the top bar tints this landscape's name; default none */
  LANDSCAPE_TONE?: 'production' | 'test' | 'mock';
  /** Whether `pi-status.huron.cssnprd.warhen.work` redirects to this landscape (at most one landscape) */
  isDefault?: boolean;
  LAMBDA_TIMEOUT_SECONDS?: number;
  LAMBDA_MEMORY_SIZE_MB?: number;
  /** Outgoing email (PLAN.md, A2 and A10) */
  EMAIL: EmailSettings;
  /** The Secrets Manager secret holding the CDM and Huron credentials, in integration-huron-person's config format */
  INTEGRATION_CONFIG_SECRET_NAME?: string;
  /** Entries loaded into the empty approver directory at the first deployment (PLAN.md, A8.1) */
  SEED?: SeedSettings;
};

export type EmailSettings = {
  /** The domain SES verifies with DKIM, e.g. pi-status.huron.cssnprd.warhen.work */
  domain: string;
  /** The From address, e.g. noreply@pi-status.huron.cssnprd.warhen.work */
  fromAddress: string;
};

export type SeedSettings = {
  /** buPrincipals given the Admin role (the first Admin must be seeded; nothing else can grant it) */
  admins?: string[];
  directory?: SeedDirectoryEntry[];
};

/** One person holding one role for one unit in the approver directory */
export type SeedDirectoryEntry = {
  /** The unit: a Huron organization's sourceIdentifier (the CDM department code) */
  unit: string;
  unitName?: string;
  /** A role from the plate buffet (e.g. Chair, CenterDirector, Dean) or UnitSubmitter */
  role: string;
  buPrincipal: string;
  name?: string;
  email?: string;
  /** Set when this person is a delegate: the buPrincipal they act for */
  delegateOf?: string;
};
