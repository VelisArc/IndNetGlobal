/**
 * Platform UI kit barrel.
 *
 * Every export is listed explicitly. `export *` would make the barrel
 * ambiguous whenever two modules expose the same symbol (the table family
 * lives in `table.tsx` and is re-exported by `data-table.tsx`, and the
 * progress bar has both a `ProgressBar` and a `Progress` alias), which
 * silently drops the symbol from the namespace.
 */

export { Alert, AlertDescription, AlertTitle } from './alert';
export { Avatar, AvatarFallback, AvatarImage } from './avatar';
export { Popover, PopoverContent, PopoverTrigger } from './popover';
export { Box, Toggle, ToggleGroup, ToggleGroupItem, ToggleItem } from './toggle-group';
export { Badge, getStatusBadge } from './badge';
export { Breadcrumbs } from './breadcrumbs';
export { Button } from './button';
export {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from './card';
export { Checkbox } from './checkbox';
export { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from './chart';
export type { ChartConfig } from './chart';
export { Collapsible, CollapsibleContent, CollapsibleTrigger } from './collapsible';
export {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from './command';
export { Slider } from './slider';
export { ConfirmationDialog } from './confirmation-dialog';
export { DataTable } from './data-table';
export { EmptyState } from './empty-state';
export { ErrorBoundary } from './error-boundary';
export { FileDropzone } from './file-dropzone';
export {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Label,
} from './form';
export { Input } from './input';
export { LoadingIndicator } from './loading-indicator';
export {
  Modal,
  ModalBody,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTrigger,
} from './modal';
export { PageHeader, PageHeaderActions, PageHeaderDescription, PageHeaderTitle } from './page-header';
export { Pagination } from './pagination';
export { Progress } from './progress';
export { ProgressBar } from './progress-bar';
export { ScrollArea, ScrollBar } from './scroll-area';
export {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './select';
export { Separator } from './separator';
export { LoadingSkeleton, Skeleton, SkeletonCard, SkeletonList, SkeletonTable } from './skeleton';
export { Stepper } from './stepper';
export { Switch } from './switch';
export {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from './table';
export { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs';
export { Textarea } from './textarea';
export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip';
export { TreeView } from './tree-view';
export { cn } from '@/lib/utils';

export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from './alert-dialog';

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './dialog';

export {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './dropdown-menu';

export {
  Toast,
  ToastAction,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  Toaster,
  useToast,
} from './toast';

export type { TreeNode } from './tree-view';
export type { ToastRecord, ToastVariant } from './toast';
