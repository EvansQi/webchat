import { Globe } from 'lucide-react';
import { Button } from '@librechat/client';
import { useBadgeRowContext } from '~/Providers';
import { useLocalize } from '~/hooks';

/**
 * Always-visible web search switch in the composer bar.
 *
 * Web search is an ephemeral-agent capability rather than a provider setting,
 * so this toggles the same state the tool palette does and works for any
 * endpoint/model that supports tool calls.
 */
export default function SearchToggle({ disabled = false }: { disabled?: boolean }) {
  const localize = useLocalize();
  const { webSearch } = useBadgeRowContext();
  const enabled = webSearch?.isToolEnabled === true;

  return (
    <Button
      type="button"
      variant="pill-toggle"
      aria-pressed={enabled}
      aria-label={localize('com_ui_web_search')}
      disabled={disabled}
      className="gap-1.5"
      onClick={() => webSearch?.handleChange({ value: !enabled })}
    >
      <Globe className="size-3.5" aria-hidden="true" />
      <span>{localize('com_ui_web_search')}</span>
    </Button>
  );
}
