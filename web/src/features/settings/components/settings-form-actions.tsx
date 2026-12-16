import { SubmitButton } from '@/components/forms/submit-button';
import { Button } from '@/components/ui/button';
import { useFormContext } from '@/lib/form-context';
import { useLocaleCopy } from '@/lib/locale-context';

/** Save + discard for a settings form. Render inside `form.AppForm`. */
export function SettingsFormActions({ label = 'Save changes' }: { label?: string }) {
  const form = useFormContext();
  const { copy } = useLocaleCopy();

  return (
    <form.Subscribe selector={(state) => state.isDirty}>
      {(isDirty) => (
        <div className='flex flex-wrap items-center gap-2'>
          <SubmitButton disabled={!isDirty}>{label}</SubmitButton>
          {isDirty && (
            <Button type='button' variant='ghost' onClick={() => form.reset()}>
              {copy.common.discard}
            </Button>
          )}
        </div>
      )}
    </form.Subscribe>
  );
}
