// @ant-design/icons compatible icon set, implemented on top of lucide-react.
// Each export accepts the antd icon props ({ size?, style?, className?, spin? }).

import React from 'react';
import {
  Aperture,
  Activity,
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  Landmark,
  BarChart3,
  Boxes,
  Brain,
  Bug,
  Calculator,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Cloud,
  CloudUpload,
  Code2,
  Copy,
  CreditCard,
  Database,
  Download,
  Droplets,
  Edit3,
  Eye,
  File,
  FileText,
  FileCheck2,
  Filter,
  Flag,
  Gauge,
  Globe,
  History,
  Info,
  Key,
  Laptop,
  LineChart,
  Link2,
  Lock,
  LockOpen,
  Mail,
  MapPin,
  Medal,
  Menu,
  Mic,
  Package,
  PackageSearch,
  Percent,
  PieChart,
  Play,
  Pause,
  Plus,
  Printer,
  Radio,
  RefreshCw,
  Rocket,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  Ship,
  ShoppingCart,
  Star,
  Square,
  RefreshCcw,
  Table2,
  Tag,
  Users,
  Terminal,
  ThumbsUp,
  Wrench,
  Trash2,
  TrendingDown,
  TrendingUp,
  Truck,
  Upload,
  User,
  UserCog,
  Wifi,
  X,
  Zap,
  Sparkles,
  Bot,
  Container,
  FileSearch,
  ClipboardList,
  Headphones,
  Coins,
  Receipt,
  Scale,
  Handshake,
  Leaf,
  Factory,
  Warehouse,
  QrCode,
  Bell,
  AlarmClock,
  Hourglass,
  CalendarClock,
  Contact2,
  IdCard,
  Briefcase,
  Building2,
  Store,
  Navigation,
  Route,
  Fuel,
  Network,
  Share2,
  Webhook,
  PlugZap,
  Cpu,
  HardDrive,
  Server,
  Layers,
  LayoutGrid,
  ListOrdered,
  Sigma,
  GitBranch,
  CircleHelp,
  ChartColumn,
  ChartArea,
  ChartLine,
  ChartPie,
  Crown,
  Gavel,
  Flame,
  Sun,
  Wind,
  Trees,
  Recycle,
  UserPlus,
  LogOut,
  Unlink,
  Phone,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Send,
  Undo2,
  PlusCircle,
  Lightbulb,
  Grid3x3,
  ChartScatter,
  MinusCircle,
  PanelLeftOpen,
  PanelLeftClose,
  Maximize,
  Compass,
  SlidersHorizontal,
  Hash,
  FlaskConical,
  Columns2,
  Tags,
  Inbox,
  Banknote,
  List,
  Smartphone,
  Monitor,
  AlignJustify,
  Box,
  ThumbsDown,
  MessageSquare,
  Volume2,
  EyeOff,
  ArrowLeft,
  ArrowRight,
  Save,
  Pencil,
  Minus,
  House,
  FolderOpen,
  Folder,
  FolderPlus,
  Paperclip,
  Smile,
  Meh,
  Frown,
  Coffee,
} from '@/components/icons/lucide-fallback';

type IconProps = {
  size?: number | string;
  className?: string;
  style?: React.CSSProperties;
  spin?: boolean;
  twoToneColor?: string;
  [key: string]: any;
};

function makeIcon(LucideIcon: React.ComponentType<any>, displayName: string) {
  const C = ({ size = 16, className = '', style, spin, ...rest }: IconProps) => (
    <LucideIcon
      size={typeof size === 'string' ? parseInt(size, 10) || 16 : size}
      className={`${className}${spin ? ' animate-spin' : ''}`}
      style={style}
      {...rest}
    />
  );
  C.displayName = displayName;
  return C;
}

export const ApiOutlined = makeIcon(Aperture, 'ApiOutlined');
export const AreaChartOutlined = makeIcon(ChartArea, 'AreaChartOutlined');
export const ArrowDownOutlined = makeIcon(ArrowDown, 'ArrowDownOutlined');
export const ArrowUpOutlined = makeIcon(ArrowUp, 'ArrowUpOutlined');
export const AuditOutlined = makeIcon(ClipboardList, 'AuditOutlined');
export const BankOutlined = makeIcon(Landmark, 'BankOutlined');
export const BarChartOutlined = makeIcon(ChartColumn, 'BarChartOutlined');
export const BatchFillingOutlined = makeIcon(Layers, 'BatchFillingOutlined');
export const BellOutlined = makeIcon(Bell, 'BellOutlined');
export const BoxPlotOutlined = makeIcon(ChartColumn, 'BoxPlotOutlined');
export const BrainOutlined = makeIcon(Brain, 'BrainOutlined');
export const BugOutlined = makeIcon(Bug, 'BugOutlined');
export const BulbOutlined = makeIcon(Sparkles, 'BulbOutlined');
export const CalculatorOutlined = makeIcon(Calculator, 'CalculatorOutlined');
export const CalendarOutlined = makeIcon(Calendar, 'CalendarOutlined');
export const CarOutlined = makeIcon(Car, 'CarOutlined');
export const CheckCircleOutlined = makeIcon(CheckCircle2, 'CheckCircleOutlined');
export const ClockCircleOutlined = makeIcon(Clock, 'ClockCircleOutlined');
export const CloseCircleOutlined = makeIcon(X, 'CloseCircleOutlined');
export const CloudOutlined = makeIcon(Cloud, 'CloudOutlined');
export const CloudUploadOutlined = makeIcon(CloudUpload, 'CloudUploadOutlined');
export const ClusterOutlined = makeIcon(Network, 'ClusterOutlined');
export const CodeOutlined = makeIcon(Code2, 'CodeOutlined');
export const ContainerOutlined = makeIcon(Container, 'ContainerOutlined');
export const CopyOutlined = makeIcon(Copy, 'CopyOutlined');
export const CreditCardOutlined = makeIcon(CreditCard, 'CreditCardOutlined');
export const DashboardOutlined = makeIcon(LayoutGrid, 'DashboardOutlined');
export const DatabaseOutlined = makeIcon(Database, 'DatabaseOutlined');
export const DeleteOutlined = makeIcon(Trash2, 'DeleteOutlined');
export const DollarCircleOutlined = makeIcon(Coins, 'DollarCircleOutlined');
export const DownloadOutlined = makeIcon(Download, 'DownloadOutlined');
export const EcoOutlined = makeIcon(Leaf, 'EcoOutlined');
export const EditOutlined = makeIcon(Edit3, 'EditOutlined');
export const EllipsisOutlined = makeIcon(Menu, 'EllipsisOutlined');
export const EnvironmentOutlined = makeIcon(MapPin, 'EnvironmentOutlined');
export const ExclamationCircleOutlined = makeIcon(AlertTriangle, 'ExclamationCircleOutlined');
export const EyeOutlined = makeIcon(Eye, 'EyeOutlined');
export const FileOutlined = makeIcon(File, 'FileOutlined');
export const FileProtectOutlined = makeIcon(FileCheck2, 'FileProtectOutlined');
export const FileTextOutlined = makeIcon(FileText, 'FileTextOutlined');
export const FilterOutlined = makeIcon(Filter, 'FilterOutlined');
export const FlagOutlined = makeIcon(Flag, 'FlagOutlined');
export const FlaskOutlined = makeIcon(Sparkles, 'FlaskOutlined');
export const GlobalOutlined = makeIcon(Globe, 'GlobalOutlined');
export const HistoryOutlined = makeIcon(History, 'HistoryOutlined');
export const InfoCircleOutlined = makeIcon(Info, 'InfoCircleOutlined');
export const InsuranceOutlined = makeIcon(ShieldCheck, 'InsuranceOutlined');
export const KeyOutlined = makeIcon(Key, 'KeyOutlined');
export const LaptopOutlined = makeIcon(Laptop, 'LaptopOutlined');
export const LineChartOutlined = makeIcon(ChartLine, 'LineChartOutlined');
export const LinkOutlined = makeIcon(Link2, 'LinkOutlined');
export const LockOutlined = makeIcon(Lock, 'LockOutlined');
export const MagicOutlined = makeIcon(Sparkles, 'MagicOutlined');
export const MapOutlined = makeIcon(MapPin, 'MapOutlined');
export const MedalOutlined = makeIcon(Medal, 'MedalOutlined');
export const OrderedListOutlined = makeIcon(ListOrdered, 'OrderedListOutlined');
export const PauseCircleOutlined = makeIcon(Pause, 'PauseCircleOutlined');
export const PercentageOutlined = makeIcon(Percent, 'PercentageOutlined');
export const PictureOutlined = makeIcon(File, 'PictureOutlined');
export const PieChartOutlined = makeIcon(ChartPie, 'PieChartOutlined');
export const PlaneOutlined = makeIcon(Navigation, 'PlaneOutlined');
export const PlayCircleOutlined = makeIcon(Play, 'PlayCircleOutlined');
export const PlusOutlined = makeIcon(Plus, 'PlusOutlined');
export const ProjectOutlined = makeIcon(Briefcase, 'ProjectOutlined');
export const RadarOutlined = makeIcon(Radio, 'RadarOutlined');
export const ReloadOutlined = makeIcon(RefreshCw, 'ReloadOutlined');
export const RobotOutlined = makeIcon(Bot, 'RobotOutlined');
export const RocketOutlined = makeIcon(Rocket, 'RocketOutlined');
export const SafetyOutlined = makeIcon(ShieldCheck, 'SafetyOutlined');
export const ScanOutlined = makeIcon(ScanLine, 'ScanOutlined');
export const ScheduleOutlined = makeIcon(CalendarClock, 'ScheduleOutlined');
export const SearchOutlined = makeIcon(Search, 'SearchOutlined');
export const SettingOutlined = makeIcon(Settings, 'SettingOutlined');
export const ShieldOutlined = makeIcon(ShieldCheck, 'ShieldOutlined');
export const ShipOutlined = makeIcon(Ship, 'ShipOutlined');
export const ShopOutlined = makeIcon(Store, 'ShopOutlined');
export const ShoppingCartOutlined = makeIcon(ShoppingCart, 'ShoppingCartOutlined');
export const StarOutlined = makeIcon(Star, 'StarOutlined');
export const StopOutlined = makeIcon(Square, 'StopOutlined');
export const SyncOutlined = makeIcon(RefreshCcw, 'SyncOutlined');
export const TableOutlined = makeIcon(Table2, 'TableOutlined');
export const TagOutlined = makeIcon(Tag, 'TagOutlined');
export const TeamOutlined = makeIcon(Users, 'TeamOutlined');
export const TemplateOutlined = makeIcon(FileText, 'TemplateOutlined');
export const TerminalOutlined = makeIcon(Terminal, 'TerminalOutlined');
export const ToolOutlined = makeIcon(Wrench, 'ToolOutlined');
export const TrendUpOutlined = makeIcon(TrendingUp, 'TrendUpOutlined');
export const TrendingDownOutlined = makeIcon(TrendingDown, 'TrendingDownOutlined');
export const TrendingUpOutlined = makeIcon(TrendingUp, 'TrendingUpOutlined');
export const TrophyOutlined = makeIcon(Medal, 'TrophyOutlined');
export const TruckOutlined = makeIcon(Truck, 'TruckOutlined');
export const UnlockOutlined = makeIcon(LockOpen, 'UnlockOutlined');
export const UploadOutlined = makeIcon(Upload, 'UploadOutlined');
export const UserGroupOutlined = makeIcon(Users, 'UserGroupOutlined');
export const UserOutlined = makeIcon(User, 'UserOutlined');
export const WarningOutlined = makeIcon(AlertTriangle, 'WarningOutlined');
export const WifiOutlined = makeIcon(Wifi, 'WifiOutlined');
export const WorkflowOutlined = makeIcon(Share2, 'WorkflowOutlined');

// Aliases seen in some pages
export const FileSearchOutlined = makeIcon(FileSearch, 'FileSearchOutlined');
export const HeadphonesOutlined = makeIcon(Headphones, 'HeadphonesOutlined');
export const HandshakeOutlined = makeIcon(Handshake, 'HandshakeOutlined');
export const QrCodeOutlined = makeIcon(QrCode, 'QrCodeOutlined');
export const ReceiptOutlined = makeIcon(Receipt, 'ReceiptOutlined');
export const ScaleOutlined = makeIcon(Scale, 'ScaleOutlined');
export const ContactOutlined = makeIcon(Contact2, 'ContactOutlined');
export const IdCardOutlined = makeIcon(IdCard, 'IdCardOutlined');
export const BuildingOutlined = makeIcon(Building2, 'BuildingOutlined');
export const RouteOutlined = makeIcon(Route, 'RouteOutlined');
export const FuelOutlined = makeIcon(Fuel, 'FuelOutlined');
export const WebhookOutlined = makeIcon(Webhook, 'WebhookOutlined');
export const PlugOutlined = makeIcon(PlugZap, 'PlugOutlined');
export const CpuOutlined = makeIcon(Cpu, 'CpuOutlined');
export const ServerOutlined = makeIcon(Server, 'ServerOutlined');
export const HardDriveOutlined = makeIcon(HardDrive, 'HardDriveOutlined');
export const AlarmClockOutlined = makeIcon(AlarmClock, 'AlarmClockOutlined');
export const HourglassOutlined = makeIcon(Hourglass, 'HourglassOutlined');
export const SigmaOutlined = makeIcon(Sigma, 'SigmaOutlined');
export const GitBranchOutlined = makeIcon(GitBranch, 'GitBranchOutlined');
export const DefaultIcon = makeIcon(CircleHelp, 'DefaultIcon');
export const AlertOutlined = makeIcon(AlertTriangle, 'AlertOutlined');
export const UnlinkOutlined = makeIcon(Unlink, 'UnlinkOutlined');
export const LogOutOutlined = makeIcon(LogOut, 'LogOutOutlined');
export const MailOutlined = makeIcon(Mail, 'MailOutlined');
export const PhoneOutlined = makeIcon(Phone, 'PhoneOutlined');
export const BarcodeOutlined = makeIcon(ScanLine, 'BarcodeOutlined');
export const QrcodeOutlined = makeIcon(QrCode, 'QrcodeOutlined');
export const SafetyCertificateOutlined = makeIcon(ShieldCheck, 'SafetyCertificateOutlined');
export const ThunderboltOutlined = makeIcon(Zap, 'ThunderboltOutlined');
export const UserAddOutlined = makeIcon(UserPlus, 'UserAddOutlined');
export const CrownOutlined = makeIcon(Crown, 'CrownOutlined');
export const WrenchOutlined = makeIcon(Wrench, 'WrenchOutlined');
export const MapPinOutlined = makeIcon(MapPin, 'MapPinOutlined');
export const ReloadOrderedOutlined = makeIcon(RefreshCw, 'ReloadOrderedOutlined');
export const UpOutlined = makeIcon(ChevronUp, 'UpOutlined');
export const DownOutlined = makeIcon(ChevronDown, 'DownOutlined');
export const GavelOutlined = makeIcon(Gavel, 'GavelOutlined');
export const UserGroupAddOutlined = makeIcon(UserPlus, 'UserGroupAddOutlined');
export const ExperimentOutlined = makeIcon(Sparkles, 'ExperimentOutlined');
export const SignalOutlined = makeIcon(Radio, 'SignalOutlined');
export const ReduceOutlined = makeIcon(TrendingDown, 'ReduceOutlined');
export const RecycleOutlined = makeIcon(Recycle, 'RecycleOutlined');
export const SolarPowerOutlined = makeIcon(Sun, 'SolarPowerOutlined');
export const WindPowerOutlined = makeIcon(Wind, 'WindPowerOutlined');
export const FactoryOutlined = makeIcon(Factory, 'FactoryOutlined');
export const TreeOutlined = makeIcon(Trees, 'TreeOutlined');
export const WaterOutlined = makeIcon(Droplets, 'WaterOutlined');
export const FireOutlined = makeIcon(Flame, 'FireOutlined');
export const LeafOutlined = makeIcon(Leaf, 'LeafOutlined');
export const MoreOutlined = makeIcon(Menu, 'MoreOutlined');

import {
  ArrowLeftRight,
  BookOpen,
  ClipboardCheck,
  Gift,
  Heart,
  Loader2,
  RotateCcw,
  Wallet,
} from 'lucide-react';

export const RuleOutlined = makeIcon(Gavel, 'RuleOutlined');
export const LoadingOutlined = makeIcon(Loader2, 'LoadingOutlined');
export const RefreshOutlined = makeIcon(RefreshCw, 'RefreshOutlined');
export const RedoOutlined = makeIcon(RotateCcw, 'RedoOutlined');
export const WalletOutlined = makeIcon(Wallet, 'WalletOutlined');
export const MergeUsersOutlined = makeIcon(Users, 'MergeUsersOutlined');

/* ---------------------------------------------------------------------------
 * Extended aliases.
 *
 * Ant Design ships a much larger icon catalogue than the subset above. Pages
 * across the platform import these names, so they are mapped onto the closest
 * Lucide equivalent instead of failing the type-check.
 * ------------------------------------------------------------------------ */
export const CheckOutlined = makeIcon(CheckCircle2, 'CheckOutlined');
export const CloseOutlined = makeIcon(X, 'CloseOutlined');
export const SendOutlined = makeIcon(Send, 'SendOutlined');
export const UndoOutlined = makeIcon(Undo2, 'UndoOutlined');
export const PlusCircleOutlined = makeIcon(PlusCircle, 'PlusCircleOutlined');
export const FundOutlined = makeIcon(Coins, 'FundOutlined');
export const LightbulbOutlined = makeIcon(Lightbulb, 'LightbulbOutlined');
export const InsightOutlined = makeIcon(ChartColumn, 'InsightOutlined');
export const RadarChartOutlined = makeIcon(ChartPie, 'RadarChartOutlined');
export const FunnelChartOutlined = makeIcon(Filter, 'FunnelChartOutlined');
export const HeatMapOutlined = makeIcon(Grid3x3, 'HeatMapOutlined');
export const ScatterChartOutlined = makeIcon(ChartScatter, 'ScatterChartOutlined');
export const TrendDownOutlined = makeIcon(TrendingDown, 'TrendDownOutlined');
export const MinusCircleOutlined = makeIcon(MinusCircle, 'MinusCircleOutlined');
export const CheckCircleTwoTone = makeIcon(CheckCircle2, 'CheckCircleTwoTone');
export const MenuUnfoldOutlined = makeIcon(PanelLeftOpen, 'MenuUnfoldOutlined');
export const MenuFoldOutlined = makeIcon(PanelLeftClose, 'MenuFoldOutlined');
export const FullscreenOutlined = makeIcon(Maximize, 'FullscreenOutlined');
export const ShareAltOutlined = makeIcon(Share2, 'ShareAltOutlined');
export const PrintOutlined = makeIcon(Printer, 'PrintOutlined');
export const BoltOutlined = makeIcon(Zap, 'BoltOutlined');
export const SparklesOutlined = makeIcon(Sparkles, 'SparklesOutlined');
export const CompassOutlined = makeIcon(Compass, 'CompassOutlined');
export const SlidersOutlined = makeIcon(SlidersHorizontal, 'SlidersOutlined');
export const NumberOutlined = makeIcon(Hash, 'NumberOutlined');
export const DeploymentUnitOutlined = makeIcon(Boxes, 'DeploymentUnitOutlined');
export const ApartmentOutlined = makeIcon(Network, 'ApartmentOutlined');
export const PartitionOutlined = makeIcon(Columns2, 'PartitionOutlined');
export const BranchesOutlined = makeIcon(GitBranch, 'BranchesOutlined');
export const TagsOutlined = makeIcon(Tags, 'TagsOutlined');
export const AuditOutlined2 = makeIcon(ClipboardList, 'AuditOutlined2');
export const InboxOutlined = makeIcon(Inbox, 'InboxOutlined');
export const ExportOutlined = makeIcon(Upload, 'ExportOutlined');
export const ImportOutlined = makeIcon(Download, 'ImportOutlined');
export const CloudSyncOutlined = makeIcon(RefreshCcw, 'CloudSyncOutlined');
export const DollarOutlined = makeIcon(Banknote, 'DollarOutlined');
export const PercentageOutlined2 = makeIcon(Percent, 'PercentageOutlined2');
export const StopOutlined2 = makeIcon(Square, 'StopOutlined2');
export const SolutionOutlined = makeIcon(ClipboardCheck, 'SolutionOutlined');
export const SafetyCertificateFilled = makeIcon(ShieldCheck, 'SafetyCertificateFilled');
export const GoldOutlined = makeIcon(Medal, 'GoldOutlined');
export const TrophyFilled = makeIcon(Medal, 'TrophyFilled');
export const RocketFilled = makeIcon(Rocket, 'RocketFilled');
export const TagsFilled = makeIcon(Tag, 'TagsFilled');
export const WalletFilled = makeIcon(Wallet, 'WalletFilled');
export const AlertFilled = makeIcon(AlertTriangle, 'AlertFilled');
export const InfoCircleFilled = makeIcon(Info, 'InfoCircleFilled');
export const QuestionCircleOutlined = makeIcon(CircleHelp, 'QuestionCircleOutlined');
export const BulbOutlined2 = makeIcon(Lightbulb, 'BulbOutlined2');
export const AreaChartOutlined2 = makeIcon(ChartArea, 'AreaChartOutlined2');
export const ColumnHeightOutlined = makeIcon(AlignJustify, 'ColumnHeightOutlined');
export const BarsOutlined = makeIcon(ChartColumn, 'BarsOutlined');
export const BlockOutlined = makeIcon(Box, 'BlockOutlined');
export const AppstoreOutlined = makeIcon(LayoutGrid, 'AppstoreOutlined');
export const OrderedListOutlined2 = makeIcon(ListOrdered, 'OrderedListOutlined2');
export const UnorderedListOutlined = makeIcon(List, 'UnorderedListOutlined');
export const ApartmentOutlined2 = makeIcon(Building2, 'ApartmentOutlined2');
export const TeamOutlined2 = makeIcon(Users, 'TeamOutlined2');
export const UsergroupAddOutlined = makeIcon(UserPlus, 'UsergroupAddOutlined');
export const ContactsOutlined = makeIcon(Contact2, 'ContactsOutlined');
export const IdcardOutlined = makeIcon(IdCard, 'IdcardOutlined');
export const SolutionOutlined2 = makeIcon(ClipboardCheck, 'SolutionOutlined2');
export const ProfileOutlined = makeIcon(User, 'ProfileOutlined');
export const EnvironmentOutlined2 = makeIcon(MapPin, 'EnvironmentOutlined2');
export const GlobalOutlined2 = makeIcon(Globe, 'GlobalOutlined2');
export const ApartmentOutlined3 = makeIcon(Network, 'ApartmentOutlined3');
export const CloudServerOutlined = makeIcon(Server, 'CloudServerOutlined');
export const DeploymentUnitOutlined2 = makeIcon(Boxes, 'DeploymentUnitOutlined2');
export const DesktopOutlined = makeIcon(Monitor, 'DesktopOutlined');
export const MobileOutlined = makeIcon(Smartphone, 'MobileOutlined');
export const DatabaseOutlined2 = makeIcon(Database, 'DatabaseOutlined2');
export const HddOutlined = makeIcon(HardDrive, 'HddOutlined');
export const ThunderboltFilled = makeIcon(Zap, 'ThunderboltFilled');
export const FireFilled = makeIcon(Flame, 'FireFilled');
export const GiftOutlined2 = makeIcon(Gift, 'GiftOutlined2');
export const CrownFilled = makeIcon(Crown, 'CrownFilled');
export const StarFilled = makeIcon(Star, 'StarFilled');
export const HeartFilled = makeIcon(Heart, 'HeartFilled');
export const LikeOutlined = makeIcon(ThumbsUp, 'LikeOutlined');
export const DislikeOutlined = makeIcon(ThumbsDown, 'DislikeOutlined');
export const CommentOutlined = makeIcon(MessageSquare, 'CommentOutlined');
export const MessageOutlined = makeIcon(MessageSquare, 'MessageOutlined');
export const NotificationOutlined = makeIcon(Bell, 'NotificationOutlined');
export const SoundOutlined = makeIcon(Volume2, 'SoundOutlined');
export const EyeInvisibleOutlined = makeIcon(EyeOff, 'EyeInvisibleOutlined');
export const SelectOutlined = makeIcon(ChevronDown, 'SelectOutlined');
export const LoadingOutlined2 = makeIcon(Loader2, 'LoadingOutlined2');
export const SyncOutlined2 = makeIcon(RefreshCcw, 'SyncOutlined2');
export const RetweetOutlined = makeIcon(RefreshCcw, 'RetweetOutlined');
export const SwapOutlined = makeIcon(ArrowLeftRight, 'SwapOutlined');
export const ExpandOutlined = makeIcon(ArrowLeftRight, 'ExpandOutlined');
export const CompressOutlined = makeIcon(ArrowLeftRight, 'CompressOutlined');
export const VerticalAlignTopOutlined = makeIcon(ArrowUp, 'VerticalAlignTopOutlined');
export const VerticalAlignBottomOutlined = makeIcon(ArrowDown, 'VerticalAlignBottomOutlined');
export const ArrowLeftOutlined = makeIcon(ArrowLeft, 'ArrowLeftOutlined');
export const ArrowRightOutlined = makeIcon(ArrowRight, 'ArrowRightOutlined');
export const ForwardOutlined = makeIcon(ArrowRight, 'ForwardOutlined');
export const RollbackOutlined = makeIcon(ArrowLeft, 'RollbackOutlined');
export const BackwardOutlined = makeIcon(ArrowLeft, 'BackwardOutlined');
export const SaveOutlined = makeIcon(Save, 'SaveOutlined');
export const EditOutlined2 = makeIcon(Pencil, 'EditOutlined2');
export const DeleteOutlined2 = makeIcon(Trash2, 'DeleteOutlined2');
export const CopyOutlined2 = makeIcon(Copy, 'CopyOutlined2');
export const SearchOutlined2 = makeIcon(Search, 'SearchOutlined2');
export const ReloadOutlined2 = makeIcon(RefreshCw, 'ReloadOutlined2');
export const CloseCircleOutlined2 = makeIcon(X, 'CloseCircleOutlined2');
export const PlusOutlined2 = makeIcon(Plus, 'PlusOutlined2');
export const MinusOutlined = makeIcon(Minus, 'MinusOutlined');
export const DollarCircleOutlined2 = makeIcon(Coins, 'DollarCircleOutlined2');
export const PieChartFilled = makeIcon(ChartPie, 'PieChartFilled');
export const AreaChartFilled = makeIcon(ChartArea, 'AreaChartFilled');
export const BarChartFilled = makeIcon(ChartColumn, 'BarChartFilled');
export const LineChartFilled = makeIcon(ChartLine, 'LineChartFilled');
export const PhoneOutlined2 = makeIcon(Phone, 'PhoneOutlined2');
export const MobileOutlined2 = makeIcon(Smartphone, 'MobileOutlined2');
export const MailOutlined2 = makeIcon(Mail, 'MailOutlined2');
export const HomeOutlined = makeIcon(House, 'HomeOutlined');
export const ShopOutlined2 = makeIcon(Store, 'ShopOutlined2');
export const BankOutlined2 = makeIcon(Landmark, 'BankOutlined2');
export const MoneyCollectOutlined = makeIcon(Coins, 'MoneyCollectOutlined');
export const PayCircleOutlined = makeIcon(CreditCard, 'PayCircleOutlined');
export const AccountBookOutlined = makeIcon(BookOpen, 'AccountBookOutlined');
export const AuditOutlined3 = makeIcon(ClipboardList, 'AuditOutlined3');
export const FileProtectOutlined2 = makeIcon(FileCheck2, 'FileProtectOutlined2');
export const FileSearchOutlined2 = makeIcon(FileSearch, 'FileSearchOutlined2');
export const FolderOpenOutlined = makeIcon(FolderOpen, 'FolderOpenOutlined');
export const FolderOutlined = makeIcon(Folder, 'FolderOutlined');
export const FolderAddOutlined = makeIcon(FolderPlus, 'FolderAddOutlined');
export const PaperClipOutlined = makeIcon(Paperclip, 'PaperClipOutlined');
export const NodeIndexOutlined = makeIcon(GitBranch, 'NodeIndexOutlined');
export const PartitionOutlined2 = makeIcon(Columns2, 'PartitionOutlined2');
export const ApartmentOutlined4 = makeIcon(Network, 'ApartmentOutlined4');
export const TeamOutlined3 = makeIcon(Users, 'TeamOutlined3');
export const ShopOutlined3 = makeIcon(Store, 'ShopOutlined3');
export const SmileOutlined = makeIcon(Smile, 'SmileOutlined');
export const MehOutlined = makeIcon(Meh, 'MehOutlined');
export const FrownOutlined = makeIcon(Frown, 'FrownOutlined');
export const CoffeeOutlined = makeIcon(Coffee, 'CoffeeOutlined');
export const RocketOutlined2 = makeIcon(Rocket, 'RocketOutlined2');
export const BuildOutlined = makeIcon(Wrench, 'BuildOutlined');
export const ToolOutlined2 = makeIcon(Wrench, 'ToolOutlined2');
export const ControlOutlined = makeIcon(SlidersHorizontal, 'ControlOutlined');
export const DashboardOutlined2 = makeIcon(LayoutGrid, 'DashboardOutlined2');
export const ProjectOutlined2 = makeIcon(Briefcase, 'ProjectOutlined2');
export const SolutionOutlined3 = makeIcon(ClipboardCheck, 'SolutionOutlined3');
export const ScheduleOutlined2 = makeIcon(CalendarClock, 'ScheduleOutlined2');
export const HistoryOutlined2 = makeIcon(History, 'HistoryOutlined2');
export const HourglassOutlined2 = makeIcon(Hourglass, 'HourglassOutlined2');
export const CheckCircleFilled = makeIcon(CheckCircle2, 'CheckCircleFilled');
export const CloseCircleFilled = makeIcon(X, 'CloseCircleFilled');
export const ExclamationCircleFilled = makeIcon(AlertTriangle, 'ExclamationCircleFilled');
export const SearchOutlined3 = makeIcon(Search, 'SearchOutlined3');
export const HomeFilled = makeIcon(House, 'HomeFilled');
export const BookFilled = makeIcon(BookOpen, 'BookFilled');
export const ContactsFilled = makeIcon(Contact2, 'ContactsFilled');
export const PhoneFilled = makeIcon(Phone, 'PhoneFilled');
export const ShopFilled = makeIcon(Store, 'ShopFilled');
export const StarFilled2 = makeIcon(Star, 'StarFilled2');
export const DownOutlined2 = makeIcon(ChevronDown, 'DownOutlined2');
export const UpOutlined2 = makeIcon(ChevronUp, 'UpOutlined2');
export const LeftOutlined = makeIcon(ChevronLeft, 'LeftOutlined');
export const RightOutlined = makeIcon(ChevronRight, 'RightOutlined');
export const DoubleLeftOutlined = makeIcon(ChevronsLeft, 'DoubleLeftOutlined');
export const DoubleRightOutlined = makeIcon(ChevronsRight, 'DoubleRightOutlined');
export const VerticalLeftOutlined = makeIcon(ChevronLeft, 'VerticalLeftOutlined');
export const VerticalRightOutlined = makeIcon(ChevronRight, 'VerticalRightOutlined');
export const RollbackOutlined2 = makeIcon(Undo2, 'RollbackOutlined2');
export const CaretRightOutlined = makeIcon(ChevronRight, 'CaretRightOutlined');
export const CaretDownOutlined = makeIcon(ChevronDown, 'CaretDownOutlined');
export const CaretUpOutlined = makeIcon(ChevronUp, 'CaretUpOutlined');
export const CaretLeftOutlined = makeIcon(ChevronLeft, 'CaretLeftOutlined');
