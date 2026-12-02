import React from 'react';
import { Airplane, CreditCard, Inbox, Shield, Ticket, Utensils } from '../icons/lucide-fallback';
import { Button } from './button';

const ICON_BY_NAME: Record<string, React.ReactNode> = {
  airplane: <Airplane className="w-6 h-6 text-text-light" />,
  plane: <Airplane className="w-6 h-6 text-text-light" />,
  ticket: <Ticket className="w-6 h-6 text-text-light" />,
  shield: <Shield className="w-6 h-6 text-text-light" />,
  utensils: <Utensils className="w-6 h-6 text-text-light" />,
  'credit-card': <CreditCard className="w-6 h-6 text-text-light" />,
};

interface EmptyStateAction {
  label: string;
  onClick: () => void;
}

interface EmptyStateProps {
  icon?: React.ReactNode;
  leftIcon?: React.ReactNode;
  title?: string;
  description?: string;
  /**
   * Call to action. Pass a `{ label, onClick }` pair for a default button, or
   * any React node (button, link, button group) for full control.
   */
  action?: EmptyStateAction | React.ReactNode;
  secondaryAction?: EmptyStateAction | React.ReactNode;
  /** Flat convenience API used by the generated workspace screens. */
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

function renderAction(action: EmptyStateAction | React.ReactNode): React.ReactNode {
  if (React.isValidElement(action)) return action;
  const spec = action as EmptyStateAction;
  return (
    <Button onClick={spec.onClick} size="sm">
      {spec.label}
    </Button>
  );
}

export function EmptyState({
  icon,
  leftIcon,
  title = 'No data found',
  description,
  action,
  secondaryAction,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  className = '',
}: EmptyStateProps) {
  const rawIcon = icon ?? leftIcon;
  const resolvedIcon =
    typeof rawIcon === 'string' ? ICON_BY_NAME[rawIcon.toLowerCase()] : rawIcon;
  const resolvedAction =
    action ?? (actionLabel && onAction ? { label: actionLabel, onClick: onAction } : undefined);
  const resolvedSecondaryAction =
    secondaryAction ??
    (secondaryActionLabel && onSecondaryAction
      ? { label: secondaryActionLabel, onClick: onSecondaryAction }
      : undefined);
  return (
    <div className={`flex flex-col items-center justify-center py-12 text-center ${className}`}>
      <div className="w-12 h-12 bg-surface-muted rounded-lg flex items-center justify-center mb-3">
        {resolvedIcon || <Inbox className="w-8 h-8 text-text-light" />}
      </div>
      <h3 className="text-base font-semibold text-text mb-1">{title}</h3>
      {description && <p className="text-sm text-text-muted max-w-sm mb-4">{description}</p>}
      {(resolvedAction || resolvedSecondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {resolvedAction ? renderAction(resolvedAction) : null}
          {resolvedSecondaryAction ? renderAction(resolvedSecondaryAction) : null}
        </div>
      )}
    </div>
  );
}