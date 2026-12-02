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

import { Gavel, Loader2, RefreshCw, RotateCcw, Users, Wallet } from 'lucide-react';

export const RuleOutlined = makeIcon(Gavel, 'RuleOutlined');
export const LoadingOutlined = makeIcon(Loader2, 'LoadingOutlined');
export const RefreshOutlined = makeIcon(RefreshCw, 'RefreshOutlined');
export const RedoOutlined = makeIcon(RotateCcw, 'RedoOutlined');
export const WalletOutlined = makeIcon(Wallet, 'WalletOutlined');
export const MergeUsersOutlined = makeIcon(Users, 'MergeUsersOutlined');
