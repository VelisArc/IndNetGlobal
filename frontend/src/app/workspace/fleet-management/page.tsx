'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Truck,
  User,
  MapPin,
  Wrench,
  Fuel,
  Route,
  Map,
  Plus,
  Eye,
  Edit,
  Trash2,
  Download,
  Upload,
  Search,
  Filter,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  RefreshCw,
  Zap,
  Database,
  Users,
  Settings,
  BarChart2,
  Clock,
  AlertTriangle,
  CheckCircle,
  XCircle,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  Copy,
  Share2,
  GitBranch,
  FlaskConical,
  Trophy,
  MessageSquare,
  Smartphone,
  Globe,
  Link,
  Calendar,
  DollarSign,
  Gauge,
  Navigation,
  MapPinCheckInside,
} from 'lucide-react';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Toaster, toast } from 'sonner';

const dateLabel = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const dateTimeLabel = (value?: string | null) =>
  value ? new Date(value).toLocaleString('en-US', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

const money = (value: number | string | undefined | null, currency = 'USD') => {
  const amount = Number(value || 0);
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString('en-US')}`;
  }
};

const VEHICLE_TYPES = [
  { value: 'truck', label: 'Truck' },
  { value: 'van', label: 'Van' },
  { value: 'car', label: 'Car' },
  { value: 'motorcycle', label: 'Motorcycle' },
  { value: 'trailer', label: 'Trailer' },
  { value: 'container', label: 'Container' },
  { value: 'reefer', label: 'Reefer' },
  { value: 'flatbed', label: 'Flatbed' },
  { value: 'tanker', label: 'Tanker' },
  { value: 'other', label: 'Other' },
];

const VEHICLE_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'repair', label: 'Repair' },
  { value: 'retired', label: 'Retired' },
  { value: 'sold', label: 'Sold' },
  { value: 'leased', label: 'Leased' },
];

const FUEL_TYPES = [
  { value: 'diesel', label: 'Diesel' },
  { value: 'petrol', label: 'Petrol' },
  { value: 'electric', label: 'Electric' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'cng', label: 'CNG' },
  { value: 'lng', label: 'LNG' },
  { value: 'hydrogen', label: 'Hydrogen' },
];

const DRIVER_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'on_leave', label: 'On Leave' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'terminated', label: 'Terminated' },
];

const TRIP_STATUSES = [
  { value: 'planned', label: 'Planned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'delayed', label: 'Delayed' },
];

const MAINTENANCE_TYPES = [
  { value: 'preventive', label: 'Preventive' },
  { value: 'corrective', label: 'Corrective' },
  { value: 'inspection', label: 'Inspection' },
  { value: 'repair', label: 'Repair' },
  { value: 'tire_change', label: 'Tire Change' },
  { value: 'oil_change', label: 'Oil Change' },
  { value: 'brake_service', label: 'Brake Service' },
  { value: 'other', label: 'Other' },
];

const MAINTENANCE_STATUSES = [
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'overdue', label: 'Overdue' },
];

const getStatusVariant = (status: string) => {
  const variants: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'secondary'> = {
    active: 'success',
    inactive: 'secondary',
    maintenance: 'warning',
    repair: 'danger',
    retired: 'secondary',
    sold: 'secondary',
    leased: 'info',
    planned: 'info',
    in_progress: 'success',
    completed: 'success',
    cancelled: 'danger',
    delayed: 'warning',
    scheduled: 'info',
    overdue: 'danger',
  };
  return variants[status] || 'secondary';
};

export default function FleetManagementPage() {
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'vehicles' | 'drivers' | 'trips' | 'maintenance' | 'fuel' | 'routes' | 'tracking'
  >('dashboard');

  // Vehicles State
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [vehiclesLoading, setVehiclesLoading] = useState(true);
  const [vehTotal, setVehTotal] = useState(0);
  const [vehPage, setVehPage] = useState(1);
  const [vehLimit] = useState(20);
  const [vehFilters, setVehFilters] = useState({
    vehicle_type: '',
    status: '',
  });

  // Drivers State
  const [drivers, setDrivers] = useState<any[]>([]);
  const [driversLoading, setDriversLoading] = useState(true);
  const [drvTotal, setDrvTotal] = useState(0);
  const [drvPage, setDrvPage] = useState(1);
  const [drvLimit] = useState(20);
  const [drvFilters, setDrvFilters] = useState({
    status: '',
  });

  // Trips State
  const [trips, setTrips] = useState<any[]>([]);
  const [tripsLoading, setTripsLoading] = useState(true);
  const [trpTotal, setTrpTotal] = useState(0);
  const [trpPage, setTrpPage] = useState(1);
  const [trpLimit] = useState(20);
  const [trpFilters, setTrpFilters] = useState({
    status: '',
    vehicle_id: '',
    driver_id: '',
  });

  // Maintenance State
  const [maintenance, setMaintenance] = useState<any[]>([]);
  const [maintenanceLoading, setMaintenanceLoading] = useState(true);
  const [mntTotal, setMntTotal] = useState(0);
  const [mntPage, setMntPage] = useState(1);
  const [mntLimit] = useState(20);
  const [mntFilters, setMntFilters] = useState({
    maintenance_type: '',
    status: '',
    vehicle_id: '',
  });

  // Fuel State
  const [fuelTransactions, setFuelTransactions] = useState<any[]>([]);
  const [fuelLoading, setFuelLoading] = useState(true);
  const [fuelTotal, setFuelTotal] = useState(0);
  const [fuelPage, setFuelPage] = useState(1);
  const [fuelLimit] = useState(20);
  const [fuelFilters, setFuelFilters] = useState({
    vehicle_id: '',
  });

  // Routes State
  const [routes, setRoutes] = useState<any[]>([]);
  const [routesLoading, setRoutesLoading] = useState(true);
  const [rteTotal, setRteTotal] = useState(0);
  const [rtePage, setRtePage] = useState(1);
  const [rteLimit] = useState(20);
  const [rteFilters, setRteFilters] = useState({
    status: '',
  });

  // Dashboard State
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState<any>(null);

  // Modals
  const [createVehModal, setCreateVehModal] = useState(false);
  const [createDrvModal, setCreateDrvModal] = useState(false);
  const [createTrpModal, setCreateTrpModal] = useState(false);
  const [createMntModal, setCreateMntModal] = useState(false);
  const [createFuelModal, setCreateFuelModal] = useState(false);
  const [createRteModal, setCreateRteModal] = useState(false);
  const [viewVehModal, setViewVehModal] = useState<any | null>(null);
  const [viewDrvModal, setViewDrvModal] = useState<any | null>(null);
  const [viewTrpModal, setViewTrpModal] = useState<any | null>(null);
  const [viewMntModal, setViewMntModal] = useState<any | null>(null);

  // Forms
  const [vehForm, setVehForm] = useState({
    vehicle_number: '',
    name: '',
    vehicle_type: 'truck',
    status: 'active',
    vin: '',
    license_plate: '',
    make: '',
    model: '',
    year: '',
    fuel_type: 'diesel',
    fuel_capacity: '',
    fuel_efficiency: '',
    max_payload: '',
    max_volume: '',
    tare_weight: '',
    gross_vehicle_weight: '',
    color: '',
    assigned_driver_id: '',
    home_base_id: '',
  });

  const [drvForm, setDrvForm] = useState({
    user_id: '',
    status: 'active',
    employee_id: '',
    license_number: '',
    license_class: '',
    license_expiry: '',
    hourly_rate: '',
    per_mile_rate: '',
    per_diem_rate: '',
  });

  const [trpForm, setTrpForm] = useState({
    vehicle_id: '',
    driver_id: '',
    shipment_id: '',
    route_id: '',
    planned_start: new Date().toISOString().split('T')[0] + 'T00:00',
    planned_end: '',
    planned_distance_km: '',
  });

  const [mntForm, setMntForm] = useState({
    vehicle_id: '',
    maintenance_type: 'preventive',
    status: 'scheduled',
    description: '',
    scheduled_date: new Date().toISOString().split('T')[0] + 'T00:00',
    service_provider_id: '',
    estimated_cost: '',
    odometer_at_service: '',
  });

  const [fuelForm, setFuelForm] = useState({
    vehicle_id: '',
    transaction_type: 'purchase',
    transaction_date: new Date().toISOString().split('T')[0],
    quantity_liters: '',
    price_per_liter: '',
    fuel_station_id: '',
    odometer_reading: '',
  });

  const [rteForm, setRteForm] = useState({
    route_number: '',
    name: '',
    description: '',
    status: 'ACTIVE',
    total_distance_km: '',
    estimated_duration_hours: '',
  });

  const [saving, setSaving] = useState(false);

  // Fetch functions
  const fetchVehicles = async (page = 1, reset = false) => {
    setVehiclesLoading(true);
    try {
      const params = new URLSearchParams({
        limit: vehLimit.toString(),
        offset: ((page - 1) * vehLimit).toString(),
      });
      if (vehFilters.vehicle_type) params.append('vehicle_type', vehFilters.vehicle_type);
      if (vehFilters.status) params.append('status', vehFilters.status);

      const response = await apiGet<any>(`/fleet-management/vehicles?${params}`);
      if (reset) setVehicles(response.data);
      else setVehicles((prev) => [...prev, ...response.data]);
      setVehTotal(response.total);
      setVehPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load vehicles');
    } finally {
      setVehiclesLoading(false);
    }
  };

  const fetchDrivers = async (page = 1, reset = false) => {
    setDriversLoading(true);
    try {
      const params = new URLSearchParams({
        limit: drvLimit.toString(),
        offset: ((page - 1) * drvLimit).toString(),
      });
      if (drvFilters.status) params.append('status', drvFilters.status);

      const response = await apiGet<any>(`/fleet-management/drivers?${params}`);
      if (reset) setDrivers(response.data);
      else setDrivers((prev) => [...prev, ...response.data]);
      setDrvTotal(response.total);
      setDrvPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load drivers');
    } finally {
      setDriversLoading(false);
    }
  };

  const fetchTrips = async (page = 1, reset = false) => {
    setTripsLoading(true);
    try {
      const params = new URLSearchParams({
        limit: trpLimit.toString(),
        offset: ((page - 1) * trpLimit).toString(),
      });
      if (trpFilters.status) params.append('status', trpFilters.status);
      if (trpFilters.vehicle_id) params.append('vehicle_id', trpFilters.vehicle_id);
      if (trpFilters.driver_id) params.append('driver_id', trpFilters.driver_id);

      const response = await apiGet<any>(`/fleet-management/trips?${params}`);
      if (reset) setTrips(response.data);
      else setTrips((prev) => [...prev, ...response.data]);
      setTrpTotal(response.total);
      setTrpPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load trips');
    } finally {
      setTripsLoading(false);
    }
  };

  const fetchMaintenance = async (page = 1, reset = false) => {
    setMaintenanceLoading(true);
    try {
      const params = new URLSearchParams({
        limit: mntLimit.toString(),
        offset: ((page - 1) * mntLimit).toString(),
      });
      if (mntFilters.maintenance_type) params.append('maintenance_type', mntFilters.maintenance_type);
      if (mntFilters.status) params.append('status', mntFilters.status);
      if (mntFilters.vehicle_id) params.append('vehicle_id', mntFilters.vehicle_id);

      const response = await apiGet<any>(`/fleet-management/maintenance?${params}`);
      if (reset) setMaintenance(response.data);
      else setMaintenance((prev) => [...prev, ...response.data]);
      setMntTotal(response.total);
      setMntPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load maintenance');
    } finally {
      setMaintenanceLoading(false);
    }
  };

  const fetchFuel = async (page = 1, reset = false) => {
    setFuelLoading(true);
    try {
      const params = new URLSearchParams({
        limit: fuelLimit.toString(),
        offset: ((page - 1) * fuelLimit).toString(),
      });
      if (fuelFilters.vehicle_id) params.append('vehicle_id', fuelFilters.vehicle_id);

      const response = await apiGet<any>(`/fleet-management/fuel-transactions?${params}`);
      if (reset) setFuelTransactions(response.data);
      else setFuelTransactions((prev) => [...prev, ...response.data]);
      setFuelTotal(response.total);
      setFuelPage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load fuel transactions');
    } finally {
      setFuelLoading(false);
    }
  };

  const fetchRoutes = async (page = 1, reset = false) => {
    setRoutesLoading(true);
    try {
      const params = new URLSearchParams({
        limit: rteLimit.toString(),
        offset: ((page - 1) * rteLimit).toString(),
      });
      if (rteFilters.status) params.append('status', rteFilters.status);

      const response = await apiGet<any>(`/fleet-management/routes?${params}`);
      if (reset) setRoutes(response.data);
      else setRoutes((prev) => [...prev, ...response.data]);
      setRteTotal(response.total);
      setRtePage(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load routes');
    } finally {
      setRoutesLoading(false);
    }
  };

  const fetchDashboard = async () => {
    setDashboardLoading(true);
    try {
      const data = await apiGet<any>('/fleet-management/dashboard/summary');
      setDashboardData(data);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load dashboard');
    } finally {
      setDashboardLoading(false);
    }
  };

  useEffect(() => {
    switch (activeTab) {
      case 'vehicles':
        fetchVehicles(1, true);
        break;
      case 'drivers':
        fetchDrivers(1, true);
        break;
      case 'trips':
        fetchTrips(1, true);
        break;
      case 'maintenance':
        fetchMaintenance(1, true);
        break;
      case 'fuel':
        fetchFuel(1, true);
        break;
      case 'routes':
        fetchRoutes(1, true);
        break;
      case 'dashboard':
        fetchDashboard();
        break;
    }
  }, [activeTab]);

  // Actions
  const createVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehForm.name || !vehForm.vehicle_type) {
      toast.error('Name and Vehicle Type are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...vehForm,
        year: vehForm.year ? parseInt(vehForm.year) : undefined,
        fuel_capacity: vehForm.fuel_capacity ? parseFloat(vehForm.fuel_capacity) : undefined,
        fuel_efficiency: vehForm.fuel_efficiency ? parseFloat(vehForm.fuel_efficiency) : undefined,
        max_payload: vehForm.max_payload ? parseFloat(vehForm.max_payload) : undefined,
        max_volume: vehForm.max_volume ? parseFloat(vehForm.max_volume) : undefined,
        tare_weight: vehForm.tare_weight ? parseFloat(vehForm.tare_weight) : undefined,
        gross_vehicle_weight: vehForm.gross_vehicle_weight ? parseFloat(vehForm.gross_vehicle_weight) : undefined,
      };
      await apiPost('/fleet-management/vehicles', payload);
      toast.success('Vehicle created');
      setCreateVehModal(false);
      resetVehForm();
      fetchVehicles(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create vehicle');
    } finally {
      setSaving(false);
    }
  };

  const createDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drvForm.user_id) {
      toast.error('User ID is required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...drvForm,
        license_expiry: drvForm.license_expiry ? new Date(drvForm.license_expiry).toISOString() : undefined,
        hourly_rate: drvForm.hourly_rate ? parseFloat(drvForm.hourly_rate) : undefined,
        per_mile_rate: drvForm.per_mile_rate ? parseFloat(drvForm.per_mile_rate) : undefined,
        per_diem_rate: drvForm.per_diem_rate ? parseFloat(drvForm.per_diem_rate) : undefined,
      };
      await apiPost('/fleet-management/drivers', payload);
      toast.success('Driver created');
      setCreateDrvModal(false);
      resetDrvForm();
      fetchDrivers(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create driver');
    } finally {
      setSaving(false);
    }
  };

  const createTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trpForm.vehicle_id || !trpForm.driver_id) {
      toast.error('Vehicle and Driver are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...trpForm,
        planned_start: new Date(trpForm.planned_start).toISOString(),
        planned_end: trpForm.planned_end ? new Date(trpForm.planned_end).toISOString() : undefined,
        planned_distance_km: trpForm.planned_distance_km ? parseFloat(trpForm.planned_distance_km) : undefined,
      };
      await apiPost('/fleet-management/trips', payload);
      toast.success('Trip created');
      setCreateTrpModal(false);
      resetTrpForm();
      fetchTrips(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create trip');
    } finally {
      setSaving(false);
    }
  };

  const startTrip = async (id: string) => {
    try {
      await apiPost(`/fleet-management/trips/${id}/start`);
      toast.success('Trip started');
      fetchTrips(trpPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to start trip');
    }
  };

  const completeTrip = async (id: string) => {
    try {
      await apiPost(`/fleet-management/trips/${id}/complete`);
      toast.success('Trip completed');
      fetchTrips(trpPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to complete trip');
    }
  };

  const cancelTrip = async (id: string) => {
    const reason = prompt('Reason for cancellation:');
    if (!reason) return;
    try {
      await apiPost(`/fleet-management/trips/${id}/cancel`, { reason });
      toast.success('Trip cancelled');
      fetchTrips(trpPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to cancel trip');
    }
  };

  const createMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mntForm.vehicle_id || !mntForm.maintenance_type) {
      toast.error('Vehicle and Maintenance Type are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...mntForm,
        scheduled_date: new Date(mntForm.scheduled_date).toISOString(),
        estimated_cost: mntForm.estimated_cost ? parseFloat(mntForm.estimated_cost) : undefined,
        odometer_at_service: mntForm.odometer_at_service ? parseFloat(mntForm.odometer_at_service) : undefined,
      };
      await apiPost('/fleet-management/maintenance', payload);
      toast.success('Maintenance scheduled');
      setCreateMntModal(false);
      resetMntForm();
      fetchMaintenance(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create maintenance');
    } finally {
      setSaving(false);
    }
  };

  const completeMaintenance = async (id: string) => {
    try {
      await apiPost(`/fleet-management/maintenance/${id}/complete`, {});
      toast.success('Maintenance completed');
      fetchMaintenance(mntPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to complete maintenance');
    }
  };

  const createFuel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fuelForm.vehicle_id || !fuelForm.quantity_liters || !fuelForm.price_per_liter) {
      toast.error('Vehicle, Quantity, and Price are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...fuelForm,
        quantity_liters: parseFloat(fuelForm.quantity_liters),
        price_per_liter: parseFloat(fuelForm.price_per_liter),
        odometer_reading: fuelForm.odometer_reading ? parseFloat(fuelForm.odometer_reading) : undefined,
      };
      await apiPost('/fleet-management/fuel-transactions', payload);
      toast.success('Fuel transaction recorded');
      setCreateFuelModal(false);
      resetFuelForm();
      fetchFuel(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to record fuel transaction');
    } finally {
      setSaving(false);
    }
  };

  const createRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rteForm.route_number || !rteForm.name) {
      toast.error('Route Number and Name are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...rteForm,
        total_distance_km: rteForm.total_distance_km ? parseFloat(rteForm.total_distance_km) : undefined,
        estimated_duration_hours: rteForm.estimated_duration_hours ? parseFloat(rteForm.estimated_duration_hours) : undefined,
      };
      await apiPost('/fleet-management/routes', payload);
      toast.success('Route created');
      setCreateRteModal(false);
      resetRteForm();
      fetchRoutes(1, true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create route');
    } finally {
      setSaving(false);
    }
  };

  // Helpers
  const resetVehForm = () => {
    setVehForm({
      vehicle_number: '',
      name: '',
      vehicle_type: 'truck',
      status: 'active',
      vin: '',
      license_plate: '',
      make: '',
      model: '',
      year: '',
      fuel_type: 'diesel',
      fuel_capacity: '',
      fuel_efficiency: '',
      max_payload: '',
      max_volume: '',
      tare_weight: '',
      gross_vehicle_weight: '',
      color: '',
      assigned_driver_id: '',
      home_base_id: '',
    });
  };

  const resetDrvForm = () => {
    setDrvForm({
      user_id: '',
      status: 'active',
      employee_id: '',
      license_number: '',
      license_class: '',
      license_expiry: '',
      hourly_rate: '',
      per_mile_rate: '',
      per_diem_rate: '',
    });
  };

  const resetTrpForm = () => {
    setTrpForm({
      vehicle_id: '',
      driver_id: '',
      shipment_id: '',
      route_id: '',
      planned_start: new Date().toISOString().split('T')[0] + 'T00:00',
      planned_end: '',
      planned_distance_km: '',
    });
  };

  const resetMntForm = () => {
    setMntForm({
      vehicle_id: '',
      maintenance_type: 'preventive',
      status: 'scheduled',
      description: '',
      scheduled_date: new Date().toISOString().split('T')[0] + 'T00:00',
      service_provider_id: '',
      estimated_cost: '',
      odometer_at_service: '',
    });
  };

  const resetFuelForm = () => {
    setFuelForm({
      vehicle_id: '',
      transaction_type: 'purchase',
      transaction_date: new Date().toISOString().split('T')[0],
      quantity_liters: '',
      price_per_liter: '',
      fuel_station_id: '',
      odometer_reading: '',
    });
  };

  const resetRteForm = () => {
    setRteForm({
      route_number: '',
      name: '',
      description: '',
      status: 'ACTIVE',
      total_distance_km: '',
      estimated_duration_hours: '',
    });
  };

  // Render functions
  const renderDashboard = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div>
        <h2 className="text-2xl font-bold text-text">Fleet Management Dashboard</h2>
        <p className="mt-1 text-sm text-text-muted">Monitor vehicles, drivers, trips, maintenance, and fuel costs</p>
      </div>

      {dashboardLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i} className="p-5">
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : dashboardData ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {[
              { label: 'Total Vehicles', value: dashboardData.overview?.vehicles?.total || 0, icon: Truck, color: 'text-blue-500' },
              { label: 'Active Vehicles', value: dashboardData.overview?.vehicles?.active || 0, icon: CheckCircle, color: 'text-green-500' },
              { label: 'Total Drivers', value: dashboardData.overview?.drivers?.total || 0, icon: Users, color: 'text-purple-500' },
              { label: 'Active Drivers', value: dashboardData.overview?.drivers?.active || 0, icon: User, color: 'text-cyan-500' },
              { label: 'Trips This Month', value: dashboardData.overview?.trips?.total || 0, icon: Navigation, color: 'text-orange-500' },
              { label: 'Overdue Maintenance', value: dashboardData.overview?.maintenance?.overdue_count || 0, icon: AlertTriangle, color: 'text-red-500' },
            ].map((stat) => (
              <Card key={stat.label} className="p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{stat.label}</p>
                    <p className="mt-1 text-2xl font-bold text-text">{stat.value}</p>
                  </div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-50">
                    <stat.icon className={`h-5 w-5 ${stat.color}`} />
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <div className="p-5 border-b">
                <h3 className="font-semibold text-text">Vehicle Status</h3>
              </div>
              <div className="p-5 space-y-3">
                {dashboardData.overview?.vehicles?.by_status?.map((s: any) => (
                  <div key={s.status} className="flex items-center justify-between">
                    <span className="capitalize text-text-muted">{s.status.replace(/_/g, ' ')}</span>
                    <Badge variant={getStatusVariant(s.status)}>{s.count}</Badge>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <div className="p-5 border-b">
                <h3 className="font-semibold text-text">Vehicle Types</h3>
              </div>
              <div className="p-5 space-y-3">
                {dashboardData.overview?.vehicles?.by_type?.map((t: any) => (
                  <div key={t.type} className="flex items-center justify-between">
                    <span className="capitalize text-text-muted">{t.type}</span>
                    <Badge variant="secondary">{t.count}</Badge>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="lg:col-span-2">
              <div className="p-5 border-b">
                <h3 className="font-semibold text-text">Cost Overview</h3>
              </div>
              <div className="p-5 grid gap-4 sm:grid-cols-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Fuel Cost</p>
                  <p className="mt-1 text-xl font-bold text-text">{money(dashboardData.overview?.costs?.fuel)}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Maintenance Cost</p>
                  <p className="mt-1 text-xl font-bold text-text">{money(dashboardData.overview?.costs?.maintenance)}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Avg Fuel Efficiency</p>
                  <p className="mt-1 text-xl font-bold text-text">{dashboardData.overview?.avg_fuel_efficiency?.toFixed(1) || 0} km/L</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Trip Completion Rate</p>
                  <p className="mt-1 text-xl font-bold text-text">{dashboardData.overview?.trips?.completion_rate?.toFixed(1) || 0}%</p>
                </div>
              </div>
            </Card>

            <Card className="lg:col-span-2">
              <div className="p-5 border-b">
                <h3 className="font-semibold text-text">Maintenance Status</h3>
              </div>
              <div className="p-5 space-y-3">
                {dashboardData.overview?.maintenance?.by_status?.map((s: any) => (
                  <div key={s.status} className="flex items-center justify-between">
                    <span className="capitalize text-text-muted">{s.status.replace(/_/g, ' ')}</span>
                    <Badge variant={getStatusVariant(s.status)}>{s.count}</Badge>
                  </div>
                ))}
                <div className="pt-2 border-t">
                  <span className="text-text-muted">Overdue</span>
                  <Badge variant={dashboardData.overview?.maintenance?.overdue_count > 0 ? 'danger' : 'success'}>
                    {dashboardData.overview?.maintenance?.overdue_count || 0}
                  </Badge>
                </div>
              </div>
            </Card>
          </div>
        </>
      ) : (
        <EmptyState icon={<Truck className="h-8 w-8 text-text-light" />} title="No dashboard data" description="No fleet data available yet." />
      )}
    </div>
  );

  const renderVehicles = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Vehicles</h2>
          <p className="mt-1 text-sm text-text-muted">Manage fleet vehicles, assignments, and specifications</p>
        </div>
        <Button onClick={() => { resetVehForm(); setCreateVehModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          Add Vehicle
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Types"
            value={vehFilters.vehicle_type}
            options={VEHICLE_TYPES}
            onChange={(e) => setVehFilters({ ...vehFilters, vehicle_type: e.target.value })}
            className="w-40"
          />
          <Select
            placeholder="All Statuses"
            value={vehFilters.status}
            options={VEHICLE_STATUSES}
            onChange={(e) => setVehFilters({ ...vehFilters, status: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {vehiclesLoading && vehicles.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : vehicles.length === 0 ? (
        <EmptyState
          icon={<Truck className="h-8 w-8 text-text-light" />}
          title="No vehicles"
          description="Add vehicles to start building your fleet."
        />
      ) : (
        <div className="space-y-4">
          {vehicles.map((v) => (
            <Card key={v.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{v.name}</h3>
                    <Badge variant="secondary">{v.vehicle_number}</Badge>
                    <Badge variant="info">{v.vehicle_type}</Badge>
                    <Badge variant="secondary">{v.fuel_type}</Badge>
                    <Badge variant={getStatusVariant(v.status)}>{v.status}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    {v.make && v.model && <span>{v.make} {v.model} {v.year ? `(${v.year})` : ''}</span>}
                    {v.license_plate && <span>Plate: <strong className="text-text">{v.license_plate}</strong></span>}
                    {v.assigned_driver && <span>Driver: <strong className="text-text">{v.assigned_driver.name || v.assigned_driver.email}</strong></span>}
                    {v.home_base && <span>Base: <strong className="text-text">{v.home_base.name}</strong></span>}
                    <span>Odometer: <strong className="text-text">{v.odometer_reading?.toLocaleString() || 0} km</strong></span>
                    <span>Efficiency: <strong className="text-text">{v.fuel_efficiency || 0} km/L</strong></span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => {}} leftIcon={<Eye className="h-3 w-3" />}>View</Button>
                  <Button variant="ghost" size="sm" leftIcon={<Edit className="h-3 w-3" />}>Edit</Button>
                  <Button variant="ghost" size="sm" leftIcon={<Wrench className="h-3 w-3" />}>Maintenance</Button>
                  <Button variant="ghost" size="sm" leftIcon={<Fuel className="h-3 w-3" />}>Fuel</Button>
                </div>
              </div>
            </Card>
          ))}

          {vehicles.length < vehTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchVehicles(vehPage + 1)} isLoading={vehiclesLoading}>
                Load More ({vehicles.length} / {vehTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderDrivers = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Drivers</h2>
          <p className="mt-1 text-sm text-text-muted">Manage driver profiles, licenses, and compliance</p>
        </div>
        <Button onClick={() => { resetDrvForm(); setCreateDrvModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          Add Driver
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Statuses"
            value={drvFilters.status}
            options={DRIVER_STATUSES}
            onChange={(e) => setDrvFilters({ ...drvFilters, status: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {driversLoading && drivers.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : drivers.length === 0 ? (
        <EmptyState
          icon={<User className="h-8 w-8 text-text-light" />}
          title="No drivers"
          description="Add drivers to assign them to vehicles and trips."
        />
      ) : (
        <div className="space-y-4">
          {drivers.map((d) => (
            <Card key={d.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{d.user?.name || d.user?.email}</h3>
                    <Badge variant="secondary">{d.driver_number}</Badge>
                    <Badge variant={getStatusVariant(d.status)}>{d.status}</Badge>
                    {d.license_class && <Badge variant="info">Class {d.license_class}</Badge>}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    {d.license_number && <span>License: <strong className="text-text">{d.license_number}</strong></span>}
                    {d.license_expiry && <span>Expires: <strong className="text-text">{dateLabel(d.license_expiry)}</strong></span>}
                    {d.medical_expiry && <span>Medical: <strong className="text-text">{dateLabel(d.medical_expiry)}</strong></span>}
                    <span>Safety Score: <strong className="text-text">{d.safety_score || 0}/100</strong></span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" leftIcon={<Eye className="h-3 w-3" />}>View</Button>
                  <Button variant="ghost" size="sm" leftIcon={<Edit className="h-3 w-3" />}>Edit</Button>
                </div>
              </div>
            </Card>
          ))}

          {drivers.length < drvTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchDrivers(drvPage + 1)} isLoading={driversLoading}>
                Load More ({drivers.length} / {drvTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderTrips = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Trips</h2>
          <p className="mt-1 text-sm text-text-muted">Plan, track, and complete trips</p>
        </div>
        <Button onClick={() => { resetTrpForm(); setCreateTrpModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          New Trip
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Statuses"
            value={trpFilters.status}
            options={TRIP_STATUSES}
            onChange={(e) => setTrpFilters({ ...trpFilters, status: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {tripsLoading && trips.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : trips.length === 0 ? (
        <EmptyState
          icon={<Navigation className="h-8 w-8 text-text-light" />}
          title="No trips"
          description="Create trips to assign vehicles and drivers."
        />
      ) : (
        <div className="space-y-4">
          {trips.map((t) => (
            <Card key={t.id} hover className={t.status === 'delayed' ? 'border-yellow-200' : t.status === 'cancelled' ? 'border-red-200' : ''}>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{t.trip_number}</h3>
                    <Badge variant={getStatusVariant(t.status)}>{t.status.replace(/_/g, ' ')}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>Vehicle: <strong className="text-text">{t.vehicle?.name || t.vehicle?.vehicle_number}</strong></span>
                    <span>Driver: <strong className="text-text">{t.driver?.user?.name || '—'}</strong></span>
                    <span>Planned: {dateTimeLabel(t.planned_start)}</span>
                    {t.actual_start && <span>Started: {dateTimeLabel(t.actual_start)}</span>}
                    {t.actual_end && <span>Completed: {dateTimeLabel(t.actual_end)}</span>}
                    <span>Distance: <strong className="text-text">{t.actual_distance_km || t.planned_distance_km || 0} km</strong></span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" leftIcon={<Eye className="h-3 w-3" />}>View</Button>
                  {t.status === 'planned' && (
                    <Button variant="outline" size="sm" onClick={() => startTrip(t.id)} leftIcon={<PlayCircle className="h-3 w-3" />}>
                      Start
                    </Button>
                  )}
                  {t.status === 'in_progress' && (
                    <Button variant="outline" size="sm" onClick={() => completeTrip(t.id)} leftIcon={<CheckCircle className="h-3 w-3" />}>
                      Complete
                    </Button>
                  )}
                  {['planned', 'in_progress'].includes(t.status) && (
                    <Button variant="ghost" size="sm" onClick={() => cancelTrip(t.id)} leftIcon={<XCircle className="h-3 w-3" />} className="text-red-600 hover:bg-red-50">
                      Cancel
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}

          {trips.length < trpTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchTrips(trpPage + 1)} isLoading={tripsLoading}>
                Load More ({trips.length} / {trpTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderMaintenance = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Maintenance</h2>
          <p className="mt-1 text-sm text-text-muted">Schedule and track vehicle maintenance</p>
        </div>
        <Button onClick={() => { resetMntForm(); setCreateMntModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          Schedule Maintenance
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Types"
            value={mntFilters.maintenance_type}
            options={MAINTENANCE_TYPES}
            onChange={(e) => setMntFilters({ ...mntFilters, maintenance_type: e.target.value })}
            className="w-40"
          />
          <Select
            placeholder="All Statuses"
            value={mntFilters.status}
            options={MAINTENANCE_STATUSES}
            onChange={(e) => setMntFilters({ ...mntFilters, status: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {maintenanceLoading && maintenance.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : maintenance.length === 0 ? (
        <EmptyState
          icon={<Wrench className="h-8 w-8 text-text-light" />}
          title="No maintenance records"
          description="Schedule maintenance to keep your fleet running smoothly."
        />
      ) : (
        <div className="space-y-4">
          {maintenance.map((m) => (
            <Card key={m.id} hover className={m.status === 'overdue' ? 'border-red-200' : ''}>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{m.maintenance_number}</h3>
                    <Badge variant="info">{m.maintenance_type.replace(/_/g, ' ')}</Badge>
                    <Badge variant={getStatusVariant(m.status)}>{m.status}</Badge>
                    {m.status === 'overdue' && <Badge variant="danger">OVERDUE</Badge>}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>Vehicle: <strong className="text-text">{m.vehicle?.name || m.vehicle?.vehicle_number}</strong></span>
                    <span>Scheduled: {dateTimeLabel(m.scheduled_date)}</span>
                    {m.actual_start && <span>Started: {dateTimeLabel(m.actual_start)}</span>}
                    {m.actual_end && <span>Completed: {dateTimeLabel(m.actual_end)}</span>}
                    {m.service_provider && <span>Provider: <strong className="text-text">{m.service_provider.name}</strong></span>}
                    <span>Cost: <strong className="text-text">{money(m.actual_cost || m.estimated_cost)}</strong></span>
                    <span>Odometer: <strong className="text-text">{m.odometer_at_service?.toLocaleString() || 0} km</strong></span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" leftIcon={<Eye className="h-3 w-3" />}>View</Button>
                  {m.status === 'scheduled' && (
                    <Button variant="outline" size="sm" onClick={() => completeMaintenance(m.id)} leftIcon={<CheckCircle className="h-3 w-3" />}>
                      Complete
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}

          {maintenance.length < mntTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchMaintenance(mntPage + 1)} isLoading={maintenanceLoading}>
                Load More ({maintenance.length} / {mntTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderFuel = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Fuel Transactions</h2>
          <p className="mt-1 text-sm text-text-muted">Track fuel purchases and consumption</p>
        </div>
        <Button onClick={() => { resetFuelForm(); setCreateFuelModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          Record Fuel
        </Button>
      </div>

      {fuelLoading && fuelTransactions.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : fuelTransactions.length === 0 ? (
        <EmptyState
          icon={<Fuel className="h-8 w-8 text-text-light" />}
          title="No fuel transactions"
          description="Record fuel purchases to track consumption and costs."
        />
      ) : (
        <div className="space-y-4">
          {fuelTransactions.map((f) => (
            <Card key={f.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{f.transaction_number}</Badge>
                    <Badge variant="info">{f.transaction_type}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>Vehicle: <strong className="text-text">{f.vehicle?.name || f.vehicle?.vehicle_number}</strong></span>
                    <span>Date: {dateLabel(f.transaction_date)}</span>
                    <span>Qty: <strong className="text-text">{f.quantity_liters} L</strong></span>
                    <span>Price: <strong className="text-text">{money(f.price_per_liter)}/L</strong></span>
                    <span>Total: <strong className="text-text">{money(f.total_cost)}</strong></span>
                    {f.fuel_station && <span>Station: <strong className="text-text">{f.fuel_station.name}</strong></span>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" leftIcon={<Eye className="h-3 w-3" />}>View</Button>
                </div>
              </div>
            </Card>
          ))}

          {fuelTransactions.length < fuelTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchFuel(fuelPage + 1)} isLoading={fuelLoading}>
                Load More ({fuelTransactions.length} / {fuelTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderRoutes = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Routes</h2>
          <p className="mt-1 text-sm text-text-muted">Manage delivery and trip routes</p>
        </div>
        <Button onClick={() => { resetRteForm(); setCreateRteModal(true); }} leftIcon={<Plus className="h-4 w-4" />}>
          Add Route
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-4">
          <Select
            placeholder="All Statuses"
            value={rteFilters.status}
            options={[
              { value: 'ACTIVE', label: 'Active' },
              { value: 'INACTIVE', label: 'Inactive' },
              { value: 'ARCHIVED', label: 'Archived' },
            ]}
            onChange={(e) => setRteFilters({ ...rteFilters, status: e.target.value })}
            className="w-40"
          />
        </div>
      </Card>

      {routesLoading && routes.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : routes.length === 0 ? (
        <EmptyState
          icon={<Route className="h-8 w-8 text-text-light" />}
          title="No routes"
          description="Create routes to optimize trip planning."
        />
      ) : (
        <div className="space-y-4">
          {routes.map((r) => (
            <Card key={r.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{r.name}</h3>
                    <Badge variant="secondary">{r.route_number}</Badge>
                    <Badge variant={r.status === 'ACTIVE' ? 'success' : r.status === 'INACTIVE' ? 'secondary' : 'warning'}>{r.status}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>Distance: <strong className="text-text">{r.total_distance_km} km</strong></span>
                    <span>Duration: <strong className="text-text">{r.estimated_duration_hours} hrs</strong></span>
                    <span>Waypoints: <strong className="text-text">{r.waypoints?.length || 0}</strong></span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" leftIcon={<Eye className="h-3 w-3" />}>View</Button>
                  <Button variant="ghost" size="sm" leftIcon={<Edit className="h-3 w-3" />}>Edit</Button>
                </div>
              </div>
            </Card>
          ))}

          {routes.length < rteTotal && (
            <div className="text-center py-4">
              <Button variant="outline" onClick={() => fetchRoutes(rtePage + 1)} isLoading={routesLoading}>
                Load More ({routes.length} / {rteTotal})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderTracking = () => (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Vehicle Tracking</h2>
          <p className="mt-1 text-sm text-text-muted">Real-time vehicle locations and trip tracking</p>
        </div>
      </div>

      {vehiclesLoading && vehicles.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : vehicles.length === 0 ? (
        <EmptyState
          icon={<Navigation className="h-8 w-8 text-text-light" />}
          title="No vehicles"
          description="Add vehicles to track their locations."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {vehicles.map((v) => (
            <Card key={v.id} hover>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-text">{v.name}</h3>
                    <Badge variant="secondary">{v.vehicle_number}</Badge>
                    <Badge variant={getStatusVariant(v.status)}>{v.status}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>Odometer: <strong className="text-text">{v.odometer_reading?.toLocaleString() || 0} km</strong></span>
                    {v.assigned_driver && <span>Driver: <strong className="text-text">{v.assigned_driver.name}</strong></span>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => {}} leftIcon={<Navigation className="h-3 w-3" />}>
                    Track
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-text">Fleet Management</h1>
          <p className="mt-1 text-sm text-text-muted">Vehicles, drivers, trips, maintenance, fuel, routes, and real-time tracking</p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="vehicles">Vehicles</TabsTrigger>
          <TabsTrigger value="drivers">Drivers</TabsTrigger>
          <TabsTrigger value="trips">Trips</TabsTrigger>
        </TabsList>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="maintenance">Maintenance</TabsTrigger>
          <TabsTrigger value="fuel">Fuel</TabsTrigger>
          <TabsTrigger value="routes">Routes</TabsTrigger>
          <TabsTrigger value="tracking">Tracking</TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard">{renderDashboard()}</TabsContent>
        <TabsContent value="vehicles">{renderVehicles()}</TabsContent>
        <TabsContent value="drivers">{renderDrivers()}</TabsContent>
        <TabsContent value="trips">{renderTrips()}</TabsContent>
        <TabsContent value="maintenance">{renderMaintenance()}</TabsContent>
        <TabsContent value="fuel">{renderFuel()}</TabsContent>
        <TabsContent value="routes">{renderRoutes()}</TabsContent>
        <TabsContent value="tracking">{renderTracking()}</TabsContent>
      </Tabs>

      {/* Modals */}
      <Modal isOpen={createVehModal} onClose={() => setCreateVehModal(false)} title="Add Vehicle" size="xl">
        <form onSubmit={createVehicle} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Name" value={vehForm.name} onChange={(e) => setVehForm({ ...vehForm, name: e.target.value })} required />
            <Select
              label="Vehicle Type"
              required
              value={vehForm.vehicle_type}
              options={VEHICLE_TYPES}
              onChange={(e) => setVehForm({ ...vehForm, vehicle_type: e.target.value })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Status"
              value={vehForm.status}
              options={VEHICLE_STATUSES}
              onChange={(e) => setVehForm({ ...vehForm, status: e.target.value })}
            />
            <Select
              label="Fuel Type"
              value={vehForm.fuel_type}
              options={FUEL_TYPES}
              onChange={(e) => setVehForm({ ...vehForm, fuel_type: e.target.value })}
            />
          </div>
          <Input label="Make" value={vehForm.make} onChange={(e) => setVehForm({ ...vehForm, make: e.target.value })} />
          <Input label="Model" value={vehForm.model} onChange={(e) => setVehForm({ ...vehForm, model: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Year" type="number" value={vehForm.year} onChange={(e) => setVehForm({ ...vehForm, year: e.target.value })} />
            <Input label="Color" value={vehForm.color} onChange={(e) => setVehForm({ ...vehForm, color: e.target.value })} />
            <Input label="License Plate" value={vehForm.license_plate} onChange={(e) => setVehForm({ ...vehForm, license_plate: e.target.value })} />
          </div>
          <Input label="VIN" value={vehForm.vin} onChange={(e) => setVehForm({ ...vehForm, vin: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Fuel Capacity (L)" type="number" step="0.01" value={vehForm.fuel_capacity} onChange={(e) => setVehForm({ ...vehForm, fuel_capacity: e.target.value })} />
            <Input label="Fuel Efficiency (km/L)" type="number" step="0.01" value={vehForm.fuel_efficiency} onChange={(e) => setVehForm({ ...vehForm, fuel_efficiency: e.target.value })} />
            <Input label="Max Payload (kg)" type="number" step="0.01" value={vehForm.max_payload} onChange={(e) => setVehForm({ ...vehForm, max_payload: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Max Volume (m³)" type="number" step="0.01" value={vehForm.max_volume} onChange={(e) => setVehForm({ ...vehForm, max_volume: e.target.value })} />
            <Input label="Tare Weight (kg)" type="number" step="0.01" value={vehForm.tare_weight} onChange={(e) => setVehForm({ ...vehForm, tare_weight: e.target.value })} />
            <Input label="GVW (kg)" type="number" step="0.01" value={vehForm.gross_vehicle_weight} onChange={(e) => setVehForm({ ...vehForm, gross_vehicle_weight: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateVehModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Add Vehicle</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={createDrvModal} onClose={() => setCreateDrvModal(false)} title="Add Driver" size="lg">
        <form onSubmit={createDriver} className="space-y-4">
          <Input label="User ID" value={drvForm.user_id} onChange={(e) => setDrvForm({ ...drvForm, user_id: e.target.value })} required />
          <Input label="Employee ID" value={drvForm.employee_id} onChange={(e) => setDrvForm({ ...drvForm, employee_id: e.target.value })} />
          <Input label="License Number" value={drvForm.license_number} onChange={(e) => setDrvForm({ ...drvForm, license_number: e.target.value })} />
          <Select
            label="License Class"
            value={drvForm.license_class}
            options={[
              { value: 'A', label: 'Class A' },
              { value: 'B', label: 'Class B' },
              { value: 'C', label: 'Class C' },
              { value: 'D', label: 'Class D' },
              { value: 'E', label: 'Class E' },
              { value: 'M', label: 'Class M' },
            ]}
            onChange={(e) => setDrvForm({ ...drvForm, license_class: e.target.value })}
          />
          <Input label="License Expiry" type="date" value={drvForm.license_expiry} onChange={(e) => setDrvForm({ ...drvForm, license_expiry: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Hourly Rate" type="number" step="0.01" value={drvForm.hourly_rate} onChange={(e) => setDrvForm({ ...drvForm, hourly_rate: e.target.value })} />
            <Input label="Per Mile Rate" type="number" step="0.01" value={drvForm.per_mile_rate} onChange={(e) => setDrvForm({ ...drvForm, per_mile_rate: e.target.value })} />
            <Input label="Per Diem Rate" type="number" step="0.01" value={drvForm.per_diem_rate} onChange={(e) => setDrvForm({ ...drvForm, per_diem_rate: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateDrvModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Add Driver</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={createTrpModal} onClose={() => setCreateTrpModal(false)} title="New Trip" size="lg">
        <form onSubmit={createTrip} className="space-y-4">
          <Select
            label="Vehicle"
            required
            placeholder="Select vehicle"
            value={trpForm.vehicle_id}
            options={vehicles.filter((v) => v.status === 'active').map((v) => ({ value: v.id, label: `${v.name} (${v.vehicle_number})` }))}
            onChange={(e) => setTrpForm({ ...trpForm, vehicle_id: e.target.value })}
          />
          <Select
            label="Driver"
            required
            placeholder="Select driver"
            value={trpForm.driver_id}
            options={drivers.filter((d) => d.status === 'active').map((d) => ({ value: d.id, label: `${d.user?.name || d.user?.email} (${d.driver_number})` }))}
            onChange={(e) => setTrpForm({ ...trpForm, driver_id: e.target.value })}
          />
          <Input label="Shipment ID (Optional)" value={trpForm.shipment_id} onChange={(e) => setTrpForm({ ...trpForm, shipment_id: e.target.value })} />
          <Input label="Route ID (Optional)" value={trpForm.route_id} onChange={(e) => setTrpForm({ ...trpForm, route_id: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Planned Start" type="datetime-local" value={trpForm.planned_start} onChange={(e) => setTrpForm({ ...trpForm, planned_start: e.target.value })} required />
            <Input label="Planned End" type="datetime-local" value={trpForm.planned_end} onChange={(e) => setTrpForm({ ...trpForm, planned_end: e.target.value })} />
          </div>
          <Input label="Planned Distance (km)" type="number" step="0.01" value={trpForm.planned_distance_km} onChange={(e) => setTrpForm({ ...trpForm, planned_distance_km: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateTrpModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create Trip</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={createMntModal} onClose={() => setCreateMntModal(false)} title="Schedule Maintenance" size="lg">
        <form onSubmit={createMaintenance} className="space-y-4">
          <Select
            label="Vehicle"
            required
            placeholder="Select vehicle"
            value={mntForm.vehicle_id}
            options={vehicles.map((v) => ({ value: v.id, label: `${v.name} (${v.vehicle_number})` }))}
            onChange={(e) => setMntForm({ ...mntForm, vehicle_id: e.target.value })}
          />
          <Select
            label="Maintenance Type"
            required
            value={mntForm.maintenance_type}
            options={MAINTENANCE_TYPES}
            onChange={(e) => setMntForm({ ...mntForm, maintenance_type: e.target.value })}
          />
          <Input label="Description" value={mntForm.description} onChange={(e) => setMntForm({ ...mntForm, description: e.target.value })} />
          <Input label="Scheduled Date" type="datetime-local" value={mntForm.scheduled_date} onChange={(e) => setMntForm({ ...mntForm, scheduled_date: e.target.value })} required />
          <Input label="Service Provider ID (Optional)" value={mntForm.service_provider_id} onChange={(e) => setMntForm({ ...mntForm, service_provider_id: e.target.value })} />
          <Input label="Estimated Cost" type="number" step="0.01" value={mntForm.estimated_cost} onChange={(e) => setMntForm({ ...mntForm, estimated_cost: e.target.value })} />
          <Input label="Odometer at Service" type="number" step="0.01" value={mntForm.odometer_at_service} onChange={(e) => setMntForm({ ...mntForm, odometer_at_service: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateMntModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Schedule Maintenance</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={createFuelModal} onClose={() => setCreateFuelModal(false)} title="Record Fuel Transaction" size="lg">
        <form onSubmit={createFuel} className="space-y-4">
          <Select
            label="Vehicle"
            required
            placeholder="Select vehicle"
            value={fuelForm.vehicle_id}
            options={vehicles.map((v) => ({ value: v.id, label: `${v.name} (${v.vehicle_number})` }))}
            onChange={(e) => setFuelForm({ ...fuelForm, vehicle_id: e.target.value })}
          />
          <Select
            label="Transaction Type"
            value={fuelForm.transaction_type}
            options={[
              { value: 'purchase', label: 'Purchase' },
              { value: 'consumption', label: 'Consumption' },
              { value: 'adjustment', label: 'Adjustment' },
            ]}
            onChange={(e) => setFuelForm({ ...fuelForm, transaction_type: e.target.value })}
          />
          <Input label="Date" type="date" value={fuelForm.transaction_date} onChange={(e) => setFuelForm({ ...fuelForm, transaction_date: e.target.value })} required />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Quantity (L)" type="number" step="0.01" value={fuelForm.quantity_liters} onChange={(e) => setFuelForm({ ...fuelForm, quantity_liters: e.target.value })} required />
            <Input label="Price/Liter" type="number" step="0.01" value={fuelForm.price_per_liter} onChange={(e) => setFuelForm({ ...fuelForm, price_per_liter: e.target.value })} required />
          </div>
          <Input label="Fuel Station ID (Optional)" value={fuelForm.fuel_station_id} onChange={(e) => setFuelForm({ ...fuelForm, fuel_station_id: e.target.value })} />
          <Input label="Odometer Reading" type="number" step="0.01" value={fuelForm.odometer_reading} onChange={(e) => setFuelForm({ ...fuelForm, odometer_reading: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateFuelModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Record Fuel</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={createRteModal} onClose={() => setCreateRteModal(false)} title="Add Route" size="lg">
        <form onSubmit={createRoute} className="space-y-4">
          <Input label="Route Number" value={rteForm.route_number} onChange={(e) => setRteForm({ ...rteForm, route_number: e.target.value })} required />
          <Input label="Name" value={rteForm.name} onChange={(e) => setRteForm({ ...rteForm, name: e.target.value })} required />
          <Input label="Description" value={rteForm.description} onChange={(e) => setRteForm({ ...rteForm, description: e.target.value })} />
          <Select
            label="Status"
            value={rteForm.status}
            options={[
              { value: 'ACTIVE', label: 'Active' },
              { value: 'INACTIVE', label: 'Inactive' },
              { value: 'ARCHIVED', label: 'Archived' },
            ]}
            onChange={(e) => setRteForm({ ...rteForm, status: e.target.value })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Distance (km)" type="number" step="0.01" value={rteForm.total_distance_km} onChange={(e) => setRteForm({ ...rteForm, total_distance_km: e.target.value })} />
            <Input label="Duration (hrs)" type="number" step="0.01" value={rteForm.estimated_duration_hours} onChange={(e) => setRteForm({ ...rteForm, estimated_duration_hours: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateRteModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Add Route</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
