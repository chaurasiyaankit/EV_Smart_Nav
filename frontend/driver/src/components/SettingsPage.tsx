import React, { useState } from 'react';
import { Settings, Bell, Shield, Car, Zap, ChevronRight, Edit2, Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

export default function SettingsPage() {
  const { user, profile, vehicle, updateProfile, upsertVehicle } = useAuth();
  
  const [avoidTolls, setAvoidTolls] = useState(false);
  const [lowBatteryWarnings, setLowBatteryWarnings] = useState(true);
  const [newStationsAlert, setNewStationsAlert] = useState(true);
  const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [isEditingVehicle, setIsEditingVehicle] = useState(false);
  const [editVehicleData, setEditVehicleData] = useState({
    company: vehicle?.company || '',
    model_name: vehicle?.model_name || '',
    variant: vehicle?.variant || '',
    battery_capacity_kwh: vehicle?.battery_capacity_kwh || 60,
    total_range_km:
      vehicle?.total_range_km ||
      (vehicle?.battery_capacity_kwh ? vehicle.battery_capacity_kwh * 5 : 300),
  });

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editProfileData, setEditProfileData] = useState({
    full_name: profile?.full_name || '',
    phone: profile?.phone || '',
  });

  const openEditVehicle = () => {
    if (vehicle) {
      setEditVehicleData({
        company: vehicle.company || '',
        model_name: vehicle.model_name || '',
        variant: vehicle.variant || '',
        battery_capacity_kwh: vehicle.battery_capacity_kwh || 60,
        total_range_km:
          vehicle.total_range_km ||
          (vehicle.battery_capacity_kwh ? vehicle.battery_capacity_kwh * 5 : 300),
      });
    }
    setIsEditingVehicle(true);
  };

  const openEditProfile = () => {
    if (profile) {
      setEditProfileData({
        full_name: profile.full_name || '',
        phone: profile.phone || '',
      });
    }
    setIsEditingProfile(true);
  };

  const handleSaveVehicle = async () => {
    await upsertVehicle(vehicle?.id ? { ...editVehicleData, id: vehicle.id } : editVehicleData);
    setIsEditingVehicle(false);
  };

  const handleSaveProfile = async () => {
    await updateProfile(editProfileData);
    setIsEditingProfile(false);
  };

  return (
    <div className="flex flex-col gap-6 w-full min-w-0 pb-10">
      {/* Header */}
      <div className="flex justify-between items-end mb-1">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] mb-1.5 flex items-center gap-3">
            <Settings className="w-8 h-8 text-[#059669]" />
            Preferences
          </h2>
          <p className="text-[#64748B] font-medium">
            Customize your navigation, vehicle limits, and account settings.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-2">
        {/* Navigation Settings */}
        <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 shadow-[0_8px_24px_rgba(23,43,58,0.04)]">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2.5 bg-[#F1F5F9] border border-[#E2E8F0] text-[#059669] rounded-xl">
              <Zap className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-extrabold text-[#0F172A]">AI Navigation</h3>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-[#F1F5F9] rounded-2xl border border-[#E2E8F0]">
              <div>
                <p className="text-[#0F172A] font-bold mb-1">Battery Fear Threshold</p>
                <p className="text-xs text-[#64748B]">
                  AI will automatically route you to a charger before you hit this level.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[#059669] font-extrabold">
                  {profile?.min_battery_buffer ?? 15}%
                </span>
                <ChevronRight className="w-4 h-4 text-[#64748B]" />
              </div>
            </div>

            <div className="flex items-center justify-between p-4 bg-[#F1F5F9] rounded-2xl border border-[#E2E8F0]">
              <div>
                <p className="text-[#0F172A] font-bold mb-1">Preferred Connectors</p>
                <p className="text-xs text-[#64748B]">
                  Only show stations compatible with these plugs.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[#0F172A] font-semibold text-sm">
                  {vehicle?.connector_type || 'Type 2, CCS2'}
                </span>
                <ChevronRight className="w-4 h-4 text-[#64748B]" />
              </div>
            </div>

            <div
              onClick={() => setAvoidTolls(!avoidTolls)}
              className="flex items-center justify-between p-4 bg-[#F1F5F9] rounded-2xl border border-[#E2E8F0] hover:border-[#059669] transition-colors cursor-pointer"
            >
              <div>
                <p className="text-[#0F172A] font-bold mb-1">Avoid Tolls</p>
                <p className="text-xs text-[#64748B]">
                  Prioritize free routes when generating AI path.
                </p>
              </div>
              <div
                className={`w-11 h-6 rounded-full relative transition-colors duration-300 ${
                  avoidTolls ? 'bg-[#059669]' : 'bg-[#CBD5E1]'
                }`}
              >
                <div
                  className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-transform duration-300 shadow-xs ${
                    avoidTolls ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Vehicle Profile */}
        <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 shadow-[0_8px_24px_rgba(23,43,58,0.04)]">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-[#F1F5F9] border border-[#E2E8F0] text-[#059669] rounded-xl">
                <Car className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-extrabold text-[#0F172A]">Vehicle Profile</h3>
            </div>
            {isEditingVehicle ? (
              <button
                onClick={handleSaveVehicle}
                className="p-2.5 bg-[#059669] text-white hover:bg-[#047857] rounded-xl transition-colors shadow-xs"
              >
                <Save className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={openEditVehicle}
                className="p-2.5 bg-[#F1F5F9] border border-[#E2E8F0] text-[#64748B] hover:text-[#059669] hover:bg-[#F1F5F9] rounded-xl transition-colors"
              >
                <Edit2 className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="space-y-4">
            <div className="p-4 bg-[#F1F5F9] rounded-2xl border border-[#E2E8F0]">
              <p className="text-[#0F172A] font-bold mb-2">Active Vehicle</p>
              {isEditingVehicle ? (
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <input
                    type="text"
                    value={editVehicleData.company}
                    onChange={(e) =>
                      setEditVehicleData({ ...editVehicleData, company: e.target.value })
                    }
                    placeholder="Make (e.g. Tesla)"
                    className="bg-white border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-sm text-[#0F172A] focus:border-[#059669] outline-none"
                  />
                  <input
                    type="text"
                    value={editVehicleData.model_name}
                    onChange={(e) =>
                      setEditVehicleData({ ...editVehicleData, model_name: e.target.value })
                    }
                    placeholder="Model"
                    className="bg-white border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-sm text-[#0F172A] focus:border-[#059669] outline-none"
                  />
                  <input
                    type="text"
                    value={editVehicleData.variant}
                    onChange={(e) =>
                      setEditVehicleData({ ...editVehicleData, variant: e.target.value })
                    }
                    placeholder="Variant (e.g. Long Range)"
                    className="col-span-2 bg-white border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-sm text-[#0F172A] focus:border-[#059669] outline-none"
                  />
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-[#059669] font-extrabold">
                      {vehicle?.company || 'Unknown'} {vehicle?.model_name || 'Vehicle'}
                    </p>
                    <p className="text-xs text-[#64748B] mt-1">
                      Variant: {vehicle?.variant || 'Standard'}
                    </p>
                  </div>
                  <div className="px-3 py-1 bg-[#F1F5F9] text-[#047857] text-xs font-bold rounded-lg border border-[#E2E8F0]">
                    Connected
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between p-4 bg-[#F1F5F9] rounded-2xl border border-[#E2E8F0]">
              <div>
                <p className="text-[#0F172A] font-bold mb-1">Battery Capacity</p>
                <p className="text-xs text-[#64748B]">Used for drain calculations.</p>
              </div>
              <div className="flex items-center gap-3">
                {isEditingVehicle ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={editVehicleData.battery_capacity_kwh}
                      onChange={(e) =>
                        setEditVehicleData({
                          ...editVehicleData,
                          battery_capacity_kwh: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-20 bg-white border border-[#E2E8F0] rounded-lg px-2 py-1 text-sm text-[#0F172A] text-right focus:border-[#059669] outline-none"
                    />
                    <span className="text-[#0F172A] font-bold text-sm">kWh</span>
                  </div>
                ) : (
                  <span className="text-[#0F172A] font-bold">
                    {vehicle?.battery_capacity_kwh || 60} kWh
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between p-4 bg-[#F1F5F9] rounded-2xl border border-[#E2E8F0]">
              <div>
                <p className="text-[#0F172A] font-bold mb-1">Total Maximum Range</p>
                <p className="text-xs text-[#64748B]">Used for accurate distance calculations.</p>
              </div>
              <div className="flex items-center gap-3">
                {isEditingVehicle ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={editVehicleData.total_range_km}
                      onChange={(e) =>
                        setEditVehicleData({
                          ...editVehicleData,
                          total_range_km: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-20 bg-white border border-[#E2E8F0] rounded-lg px-2 py-1 text-sm text-[#0F172A] text-right focus:border-[#059669] outline-none"
                    />
                    <span className="text-[#0F172A] font-bold text-sm">km</span>
                  </div>
                ) : (
                  <span className="text-[#0F172A] font-bold">
                    {vehicle?.total_range_km ||
                      (vehicle?.battery_capacity_kwh ? vehicle.battery_capacity_kwh * 5 : 300)}{' '}
                    km
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Notifications */}
        <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 shadow-[0_8px_24px_rgba(23,43,58,0.04)]">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2.5 bg-[#F1F5F9] border border-[#E2E8F0] text-[#059669] rounded-xl">
              <Bell className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-extrabold text-[#0F172A]">Notifications</h3>
          </div>

          <div className="space-y-4">
            <div
              onClick={() => setLowBatteryWarnings(!lowBatteryWarnings)}
              className="flex items-center justify-between p-4 bg-[#F1F5F9] rounded-2xl border border-[#E2E8F0] hover:border-[#059669] transition-colors cursor-pointer"
            >
              <div>
                <p className="text-[#0F172A] font-bold mb-1">Low Battery Warnings</p>
                <p className="text-xs text-[#64748B]">
                  Push notifications when battery drops below 20%
                </p>
              </div>
              <div
                className={`w-11 h-6 rounded-full relative transition-colors duration-300 ${
                  lowBatteryWarnings ? 'bg-[#059669]' : 'bg-[#CBD5E1]'
                }`}
              >
                <div
                  className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-transform duration-300 shadow-xs ${
                    lowBatteryWarnings ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </div>
            </div>

            <div
              onClick={() => setNewStationsAlert(!newStationsAlert)}
              className="flex items-center justify-between p-4 bg-[#F1F5F9] rounded-2xl border border-[#E2E8F0] hover:border-[#059669] transition-colors cursor-pointer"
            >
              <div>
                <p className="text-[#0F172A] font-bold mb-1">New Charging Stations</p>
                <p className="text-xs text-[#64748B]">
                  Alert me when new stations open nearby
                </p>
              </div>
              <div
                className={`w-11 h-6 rounded-full relative transition-colors duration-300 ${
                  newStationsAlert ? 'bg-[#059669]' : 'bg-[#CBD5E1]'
                }`}
              >
                <div
                  className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-transform duration-300 shadow-xs ${
                    newStationsAlert ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Security */}
        <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 shadow-[0_8px_24px_rgba(23,43,58,0.04)]">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-[#F1F5F9] border border-[#E2E8F0] text-[#047857] rounded-xl">
                <Shield className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-extrabold text-[#0F172A]">Security &amp; Privacy</h3>
            </div>
            {isEditingProfile ? (
              <button
                onClick={handleSaveProfile}
                className="p-2.5 bg-[#059669] text-white hover:bg-[#047857] rounded-xl transition-colors shadow-xs"
              >
                <Save className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={openEditProfile}
                className="p-2.5 bg-[#F1F5F9] border border-[#E2E8F0] text-[#64748B] hover:text-[#059669] hover:bg-[#F1F5F9] rounded-xl transition-colors"
              >
                <Edit2 className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="space-y-4">
            <div className="w-full p-4 bg-[#F1F5F9] rounded-2xl border border-[#E2E8F0] mb-2">
              <p className="text-[#0F172A] font-bold mb-2">Account Holder</p>
              {isEditingProfile ? (
                <div className="flex flex-col gap-2 mt-2">
                  <input
                    type="text"
                    value={editProfileData.full_name}
                    onChange={(e) =>
                      setEditProfileData({ ...editProfileData, full_name: e.target.value })
                    }
                    placeholder="Full Name"
                    className="bg-white border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-sm text-[#0F172A] focus:border-[#059669] outline-none"
                  />
                  <input
                    type="tel"
                    value={editProfileData.phone}
                    onChange={(e) =>
                      setEditProfileData({ ...editProfileData, phone: e.target.value })
                    }
                    placeholder="Phone Number"
                    className="bg-white border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-sm text-[#0F172A] focus:border-[#059669] outline-none"
                  />
                  <p className="text-xs text-[#64748B] mt-1">
                    Email: {user?.email} (Cannot be changed)
                  </p>
                </div>
              ) : (
                <div className="text-left">
                  <p className="text-xs font-semibold text-[#0F172A] mb-0.5">
                    {profile?.full_name || 'No name provided'}
                  </p>
                  <p className="text-xs text-[#64748B] mb-0.5">{user?.email}</p>
                  {profile?.phone && <p className="text-xs text-[#64748B]">{profile.phone}</p>}
                </div>
              )}
            </div>

            {statusNotice && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold border ${
                  statusNotice.type === 'success'
                    ? 'bg-[#F1F5F9] border-[#059669]/30 text-[#047857]'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {statusNotice.text}
              </div>
            )}

            <button
              type="button"
              onClick={async () => {
                if (!user?.email) return;
                const { error } = await supabase.auth.resetPasswordForEmail(user.email);
                setStatusNotice(
                  error
                    ? { type: 'error', text: error.message }
                    : { type: 'success', text: `Password reset email sent to ${user.email}.` }
                );
              }}
              className="w-full flex items-center justify-between p-4 bg-[#F1F5F9] rounded-2xl border border-[#E2E8F0] hover:border-[#059669] transition-colors"
            >
              <div className="text-left">
                <p className="text-[#0F172A] font-bold mb-1">Change Password</p>
                <p className="text-xs text-[#64748B]">Send reset link to email</p>
              </div>
              <ChevronRight className="w-4 h-4 text-[#64748B]" />
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusNotice({
                  type: 'error',
                  text: 'Self-service account erasure requires contacting your platform administrator to preserve booking audit logs.',
                });
              }}
              className="w-full flex items-center justify-between p-4 bg-red-50/70 rounded-2xl border border-red-200 hover:bg-red-50 transition-colors group"
            >
              <div className="text-left">
                <p className="text-red-600 font-bold mb-1">Delete Account</p>
                <p className="text-xs text-red-500">Permanently erase all trip data</p>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
