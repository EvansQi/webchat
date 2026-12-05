import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { TooltipAnchor } from '@librechat/client';
import { SystemRoles } from 'librechat-data-provider';
import type { ModelSelectorProps } from '~/common';
import {
  renderModelSpecs,
  renderEndpoints,
  renderSearchResults,
  renderCustomGroups,
} from './components';
import { ModelSelectorProvider, useModelSelectorContext } from './ModelSelectorContext';
import { useShortcutAriaKey, useShortcutHint } from '~/hooks/useKeyboardShortcuts';
import { ModelSelectorChatProvider } from './ModelSelectorChatContext';
import { getSelectedIcon, getDisplayValue } from './utils';
import { activateCatalog } from '~/hooks/useCatalogWarmup';
import QuickProviderDialog from './QuickProviderDialog';
import { CustomMenu as Menu } from './CustomMenu';
import { isModelSelectorShown } from './shown';
import DialogManager from './DialogManager';
import { useAuthContext, useLocalize } from '~/hooks';

function activateSelectorCatalogs(open: boolean) {
  if (!open) return;
  activateCatalog('models');
  activateCatalog('agents');
  activateCatalog('assistants');
}

/** How the selector presents itself as a field of a form, where the chat header's own
 *  identity (its shortcut, its test id, its hug-the-content width) does not apply. */
export interface ModelSelectorField {
  /** The trigger's id, so a label can point at it. */
  id: string;
  invalid?: boolean;
  describedBy?: string;
  /** The id of the visible label beside the field. The trigger is then named by that
   *  label and its own current value, the way a form select is. */
  labelledBy?: string;
  /** Extra classes for the selector's popovers, the endpoint list and its submenus. */
  popoverClassName?: string;
}

export function ModelSelectorContent({
  field,
  compact = false,
}: { field?: ModelSelectorField; compact?: boolean } = {}) {
  const localize = useLocalize();
  const { user } = useAuthContext();
  const isAdmin = user?.role === SystemRoles.ADMIN;
  const [quickOpen, setQuickOpen] = useState(false);
  const modelSelectorHint = useShortcutHint('openModelSelector', localize('com_ui_select_model'));
  const modelSelectorAriaKey = useShortcutAriaKey('openModelSelector');

  const {
    // LibreChat
    agentsMap,
    modelSpecs,
    mappedEndpoints,
    endpointsConfig,
    // State
    searchValue,
    searchResults,
    selectedValues,
    // Functions
    setSearchValue,
    setSelectedValues,
    // Dialog
    keyDialogOpen,
    onOpenChange,
    keyDialogEndpoint,
  } = useModelSelectorContext();

  const selectedIcon = useMemo(
    () =>
      getSelectedIcon({
        mappedEndpoints: mappedEndpoints ?? [],
        selectedValues,
        modelSpecs,
        endpointsConfig,
        agentsMap,
      }),
    [mappedEndpoints, selectedValues, modelSpecs, endpointsConfig, agentsMap],
  );
  const selectedDisplayValue = useMemo(
    () =>
      getDisplayValue({
        localize,
        agentsMap,
        modelSpecs,
        selectedValues,
        mappedEndpoints,
      }),
    [localize, agentsMap, modelSpecs, selectedValues, mappedEndpoints],
  );

  /** Label first, then the value shown in the trigger, so it reads "Model, gpt-4o". */
  const valueId = field ? `${field.id}-value` : undefined;
  const labelledBy = field?.labelledBy ? `${field.labelledBy} ${valueId}` : undefined;
  const button = (
    <button
      id={field?.id}
      /* Inside the composer's form a typeless button submits it, so the
         compact (composer) variant is always an explicit button. */
      type={field || compact ? 'button' : undefined}
      data-testid={field ? 'model-field-button' : 'model-selector-button'}
      aria-keyshortcuts={field ? undefined : modelSelectorAriaKey}
      aria-describedby={field?.describedBy}
      className={
        field
          ? 'border-border-light bg-presentation text-text-primary hover:bg-surface-active-alt rounded-theme-control flex h-9 w-full max-w-full items-center gap-2 border px-3 py-2 text-sm'
          : compact
            ? 'border-border-light bg-presentation text-text-primary hover:bg-surface-active-alt rounded-theme-control flex h-theme-button-compact max-w-full items-center gap-1.5 border px-2 text-xs'
            : 'border-border-light bg-presentation text-text-primary hover:bg-surface-active-alt rounded-theme-control flex h-9 max-w-full items-center gap-2 border px-3 py-2 text-sm'
      }
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : localize('com_ui_select_model')}
    >
      {selectedIcon && React.isValidElement(selectedIcon) && (
        <div className="flex shrink-0 items-center justify-center overflow-hidden">
          {selectedIcon}
        </div>
      )}
      <span id={valueId} className="truncate text-start">
        {selectedDisplayValue}
      </span>
    </button>
  );
  /** A form field is named by the label beside it, so a hint over it would only repeat
   *  that label; the chat header has no label and keeps the hint and its shortcut. */
  const trigger = field ? (
    button
  ) : (
    <TooltipAnchor
      aria-label={localize('com_ui_select_model')}
      description={modelSelectorHint}
      render={button}
    />
  );

  return (
    <div
      className={
        field
          ? 'relative flex w-full min-w-0 flex-col gap-2'
          : compact
            ? 'relative flex max-w-[11rem] min-w-0 flex-col items-start'
            : 'relative flex max-w-[60vw] min-w-0 flex-col items-center gap-2 sm:max-w-xs'
      }
    >
      <Menu
        className={field ? 'justify-start' : undefined}
        popoverClassName={field?.popoverClassName}
        onOpenChange={activateSelectorCatalogs}
        values={selectedValues}
        onValuesChange={(values: Record<string, any>) => {
          setSelectedValues({
            endpoint: values.endpoint || '',
            model: values.model || '',
            modelSpec: values.modelSpec || '',
          });
        }}
        onSearch={(value) => setSearchValue(value)}
        combobox={<input id={field ? `${field.id}-search` : 'model-search'} placeholder=" " />}
        comboboxLabel={localize('com_endpoint_search_models')}
        trigger={trigger}
      >
        {searchResults ? (
          renderSearchResults(searchResults, localize, searchValue)
        ) : (
          <>
            {/* Render ungrouped modelSpecs (no group field) */}
            {renderModelSpecs(
              modelSpecs?.filter((spec) => !spec.group) || [],
              selectedValues.modelSpec || '',
            )}
            {/* Render endpoints (will include grouped specs matching endpoint names) */}
            {renderEndpoints(mappedEndpoints ?? [])}
            {/* Render custom groups (specs with group field not matching any endpoint) */}
            {renderCustomGroups(modelSpecs || [], mappedEndpoints ?? [])}
          </>
        )}
        {isAdmin && !searchResults && (
          <div className="border-border-light mt-1 border-t pt-1">
            <button
              type="button"
              className="text-text-secondary hover:bg-surface-hover hover:text-text-primary flex w-full items-center gap-2 rounded-theme-control px-3 py-2 text-start text-sm"
              onClick={() => setQuickOpen(true)}
            >
              <Plus className="icon-sm" aria-hidden="true" />
              {localize('com_ui_quick_provider_add')}
            </button>
          </div>
        )}
      </Menu>
      <QuickProviderDialog open={quickOpen} onOpenChange={setQuickOpen} />
      <DialogManager
        keyDialogOpen={keyDialogOpen}
        onOpenChange={onOpenChange}
        endpointsConfig={endpointsConfig || {}}
        keyDialogEndpoint={keyDialogEndpoint || undefined}
      />
    </div>
  );
}

export default function ModelSelector({
  startupConfig,
  compact = false,
}: ModelSelectorProps & { compact?: boolean }) {
  if (!isModelSelectorShown(startupConfig)) {
    return null;
  }

  return (
    <ModelSelectorChatProvider>
      <ModelSelectorProvider startupConfig={startupConfig}>
        <ModelSelectorContent compact={compact} />
      </ModelSelectorProvider>
    </ModelSelectorChatProvider>
  );
}
