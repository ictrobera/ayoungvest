import type { AdminUserDetail } from '@ayoungvest/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { useSetUserRoles } from '../../hooks';

import { ReauthCancelledError, useReauth } from '@/features/auth/useReauth';
import { errorMessage } from '@/shared/api/error-messages';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { Form, FormControl, FormField, FormItem, FormLabel, useFormField } from '@/shared/ui/form';
import { Textarea } from '@/shared/ui/textarea';

// Role editor (PP1.2-S05, ADM-01, TRS-06, SEC-03): admins set curator, moderator and admin with a
// reason; member is always on. Saving needs a recent password re-entry (the dialog opens on
// REAUTH_REQUIRED). LAST_ADMIN and USER_NOT_ELIGIBLE come back as messages; typed values stay.

const STAFF = ['curator', 'moderator', 'admin'] as const;
type Staff = (typeof STAFF)[number];

const formSchema = z.object({
  curator: z.boolean(),
  moderator: z.boolean(),
  admin: z.boolean(),
  reason: z.string().trim().min(5, 'reasonShort').max(500, 'reasonLong'),
});
type RoleForm = z.infer<typeof formSchema>;

const initial = (roles: readonly string[]): RoleForm => ({
  curator: roles.includes('curator'),
  moderator: roles.includes('moderator'),
  admin: roles.includes('admin'),
  reason: '',
});

function ReasonError() {
  const { t } = useTranslation(['admin']);
  const { error, formMessageId } = useFormField();
  if (!error?.message) return null;
  return (
    <p id={formMessageId} className="text-sm text-destructive">
      {t(`admin:users.roleEditor.${error.message}`)}
    </p>
  );
}

export function RoleEditor({ user, isSelf }: { user: AdminUserDetail; isSelf: boolean }) {
  const { t } = useTranslation(['admin', 'errors']);
  const save = useSetUserRoles(user.id);
  const { withReauth, dialog } = useReauth();
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<RoleForm>({
    resolver: zodResolver(formSchema),
    defaultValues: initial(user.roles),
  });
  const [admin, reason] = useWatch({ control: form.control, name: ['admin', 'reason'] });

  const onSubmit = form.handleSubmit(async (values) => {
    setDone(false);
    setProblem(null);
    const roles = ['member' as const, ...STAFF.filter((role) => values[role])];
    try {
      const result = await withReauth(() => save.mutateAsync({ roles, reason: values.reason }));
      form.reset({ ...initial(result.roles), reason: '' });
      setDone(true);
    } catch (error) {
      if (error instanceof ReauthCancelledError) return;
      const { key, values: params } = errorMessage(error);
      setProblem(t(key, params ?? {}));
    }
  });

  return (
    <section aria-labelledby="role-editor" className="mt-8 rounded-md border p-4">
      <h2 id="role-editor" className="text-lg font-semibold">
        {t('admin:users.roleEditor.title')}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{t('admin:users.roleEditor.intro')}</p>
      <Form {...form}>
        <form noValidate onSubmit={onSubmit} className="mt-4 flex flex-col gap-4">
          <fieldset className="flex flex-col gap-3">
            <legend className="sr-only">{t('admin:users.roleEditor.title')}</legend>
            <div className="flex items-center gap-3">
              <Checkbox id="role-member" checked disabled />
              <label htmlFor="role-member" className="text-sm text-muted-foreground">
                {t('admin:roles.member')}
              </label>
            </div>
            {STAFF.map((role: Staff) => (
              <FormField
                key={role}
                control={form.control}
                name={role}
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-3">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(checked) => field.onChange(checked === true)}
                        onBlur={field.onBlur}
                        ref={field.ref}
                        name={field.name}
                      />
                    </FormControl>
                    <FormLabel className="font-normal">{t(`admin:roles.${role}`)}</FormLabel>
                  </FormItem>
                )}
              />
            ))}
          </fieldset>
          {isSelf && !admin && (
            <p role="alert" className="text-sm text-destructive">
              {t('admin:users.roleEditor.selfWarning')}
            </p>
          )}
          <FormField
            control={form.control}
            name="reason"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('admin:users.roleEditor.reason')}</FormLabel>
                <FormControl>
                  <Textarea rows={3} maxLength={500} {...field} />
                </FormControl>
                <p className="text-xs text-muted-foreground">
                  {t('admin:users.roleEditor.reasonCount', { count: reason.length })}
                </p>
                <ReasonError />
              </FormItem>
            )}
          />
          <div role="alert" className="text-sm text-destructive empty:hidden">
            {problem}
          </div>
          <p role="status" className="text-sm empty:hidden">
            {done ? t('admin:users.roleEditor.saved') : null}
          </p>
          <Button type="submit" className="self-start" disabled={save.isPending}>
            {t('admin:users.roleEditor.submit')}
          </Button>
        </form>
      </Form>
      {dialog}
    </section>
  );
}
