import React, { useEffect, useState } from "react";
import { User, Building2, Briefcase, Phone, MapPin, ShieldAlert, Save, Loader2, CheckCircle2 } from "lucide-react";
import { PageContainer, PageHeader } from "../components/common";
import { formatRoleLabel } from "../utils/roleLabels";
import { apiClient } from "../services/api";
import { useAuth } from "../hooks/useAuth";

interface PersonalProfile {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  phone?: string | null;
  address?: string | null;
  emergencyContact?: string | null;
  status: string;
  joiningDate: string;
  department?: { id: string; name: string } | null;
  designation?: { id: string; name: string } | null;
  supervisor?: { id: string; name: string; employeeCode: string } | null;
}

export const MyProfilePage: React.FC = () => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<PersonalProfile | null>(null);
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const res = await apiClient<{ employee: PersonalProfile }>("/api/employees/me");
        if (res.data?.employee) {
          setProfile(res.data.employee);
          setPhone(res.data.employee.phone || "");
          setAddress(res.data.employee.address || "");
          setEmergencyContact(res.data.employee.emergencyContact || "");
        }
      } catch (err: any) {
        setError(err?.message || "Failed to load profile");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const res = await apiClient<{ employee: PersonalProfile }>("/api/employees/me", {
        method: "PATCH",
        body: JSON.stringify({
          phone: phone.trim() || null,
          address: address.trim() || null,
          emergencyContact: emergencyContact.trim() || null,
        }),
      });
      if (res.data?.employee) setProfile(res.data.employee);
      setSuccess("Contact details updated successfully.");
    } catch (err: any) {
      setError(err?.message || "Failed to update contact details.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer maxWidth="max-w-4xl">
      <PageHeader
        title="My Personal Profile"
        subtitle="View your employment details and update permitted personal contact information."
        icon={<User className="w-5 h-5" />}
        breadcrumbs={[
          { label: "Dashboard", to: "/dashboard" },
          { label: "My Profile" },
        ]}
      />

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#f47b5b]" />
        </div>
      ) : !profile ? (
        <div className="bg-white border border-[#eadbd2] rounded-2xl p-6 text-sm text-[#77716e]">
          {error || "No employee profile linked."}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-[#eadbd2] rounded-[22px] p-6 space-y-4">
            <h2 className="font-heading font-bold text-base text-[#252525]">
              Employment Information (Read-Only)
            </h2>
            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-[#eadbd2]/60">
                <span className="text-[#77716e]">Full Name</span>
                <span className="font-semibold text-[#252525]">{profile.name}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#eadbd2]/60">
                <span className="text-[#77716e]">Employee Code</span>
                <span className="font-mono font-semibold text-[#252525]">{profile.employeeCode}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#eadbd2]/60">
                <span className="text-[#77716e]">Work Email</span>
                <span className="text-[#252525]">{profile.email}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#eadbd2]/60">
                <span className="text-[#77716e] flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5" /> Department
                </span>
                <span className="font-semibold text-[#252525]">{profile.department?.name || "Unassigned"}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#eadbd2]/60">
                <span className="text-[#77716e] flex items-center gap-1">
                  <Briefcase className="w-3.5 h-3.5" /> Designation
                </span>
                <span className="font-semibold text-[#252525]">{profile.designation?.name || "Unassigned"}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#eadbd2]/60">
                <span className="text-[#77716e]">Reporting Supervisor</span>
                <span className="text-[#252525]">{profile.supervisor?.name || "None"}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[#77716e]">Assigned Role</span>
                <span className="font-semibold text-[#f47b5b]">{formatRoleLabel(user?.role)}</span>
              </div>
            </div>
          </div>

          <form onSubmit={handleSave} className="bg-white border border-[#eadbd2] rounded-[22px] p-6 space-y-4">
            <h2 className="font-heading font-bold text-base text-[#252525]">
              Update Permitted Contact Details
            </h2>
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {error}
              </div>
            )}
            {success && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>{success}</span>
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-[#252525] mb-1 flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-[#f47b5b]" /> Phone Number
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2 rounded-xl border border-[#eadbd2] text-xs bg-[#fffcfb] focus:outline-none focus:border-[#f47b5b]"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[#252525] mb-1 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#f47b5b]" /> Residential Address
              </label>
              <textarea
                rows={3}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="City, State, PIN"
                className="w-full px-3.5 py-2 rounded-xl border border-[#eadbd2] text-xs bg-[#fffcfb] focus:outline-none focus:border-[#f47b5b]"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[#252525] mb-1 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 text-[#f47b5b]" /> Emergency Contact
              </label>
              <input
                type="text"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="Name & Phone Number"
                className="w-full px-3.5 py-2 rounded-xl border border-[#eadbd2] text-xs bg-[#fffcfb] focus:outline-none focus:border-[#f47b5b]"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 px-4 rounded-xl bg-[#f47b5b] text-white text-xs font-semibold hover:bg-[#e96849] transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save Contact Details</span>
            </button>
          </form>
        </div>
      )}
    </PageContainer>
  );
};
