// Email templates (PM0.2-S10). Modules define theirs with `defineEmailTemplate` and register them
// (P1.1: verify-email, reset-password). Strings live in `packages/shared/locales/<locale>/email.json`.

export type EmailTemplate = {
  id: string;
  subjectKey: string;
  paragraphKeys: readonly string[];
  /** A button link; `urlVar` names the variable holding the URL. */
  action?: { labelKey: string; urlVar: string };
  /**
   * `current`: may go to the user's current, unverified address (account security only:
   * verification, password reset, "this wasn't me"). `verified`: everything else (D-184).
   */
  recipient: 'verified' | 'current';
  /**
   * An account-security email the member is waiting for or must see at once (verification,
   * password reset and change, deletion): sent before the others and may use the slots kept
   * back from the hourly limit (PP1.14-Y4, D-663).
   */
  security?: true;
  /** Account states that may still receive this email; active accounts always can (D-184). */
  allowedAccountStates?: readonly ('suspended' | 'deleted')[];
};

export const defineEmailTemplate = (template: EmailTemplate): EmailTemplate => template;

export class EmailTemplateRegistry {
  private readonly templates = new Map<string, EmailTemplate>();

  register(template: EmailTemplate): void {
    if (this.templates.has(template.id)) {
      throw new Error(`Email template "${template.id}" is already registered`);
    }
    this.templates.set(template.id, template);
  }

  get(id: string): EmailTemplate | undefined {
    return this.templates.get(id);
  }

  /** The job priority of an email (D-663): 0 for account security, 1 for the rest. */
  priorityOf(id: string): number {
    return this.templates.get(id)?.security ? 0 : 1;
  }
}
