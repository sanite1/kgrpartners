import { useDebouncedValue } from "@/lib/network/hooks/useDebouncedValue";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Printer, Plus, RotateCcw, TriangleAlert } from "lucide-react";
import PageMeta from "@/components/shared/PageMeta";
import PageHead from "../components/console/PageHead";
import SearchSelect from "../components/console/SearchSelect";
import Modal from "../components/console/Modal";
import BusForm from "../components/buses/BusForm";
import TicketCard from "../components/receipts/TicketCard";
import { useGetBuses } from "@/lib/network/api/bus.api";
import { useGetBatteries } from "@/lib/network/api/battery.api";
import { useGetCurrentTripPrice } from "@/lib/network/api/tripPrice.api";
import { useCreateReceipt } from "@/lib/network/api/receipt.api";
import type { Bus } from "@/lib/network/types/bus.types";
import type { BatteryStatus } from "@/lib/network/types/battery.types";
import type { Receipt } from "@/lib/network/types/receipt.types";
import type { ApiErrorResponse } from "@/lib/network/types/api.types";
import { cn, fmtNaira } from "@/lib/utils";
import { inputClasses, labelClasses } from "../components/console/form";

const todayString = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

// current Lagos time as HH:MM for the default departure time
const nowTimeString = () =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());

const BATTERY_STATUS_LABEL: Record<BatteryStatus, string> = {
  active: "Active",
  faulty: "Faulty",
  charging: "Charging",
  fully_charged: "Fully charged",
  not_charged: "Not charged",
  not_in_use: "Not in use",
};

export default function GenerateReceipt() {
  const [busSearch, setBusSearch] = useState("");
  const [busOpen, setBusOpen] = useState(false);
  const [selectedBus, setSelectedBus] = useState<Bus | null>(null);
  const [batterySearch, setBatterySearch] = useState("");
  const [batteryOpen, setBatteryOpen] = useState(false);
  const [batteryName, setBatteryName] = useState("");
  const [batteryPercent, setBatteryPercent] = useState("100");
  const [voltage, setVoltage] = useState("");
  const [timeOut, setTimeOut] = useState(nowTimeString);
  const [trips, setTrips] = useState("1");
  const [checkIn, setCheckIn] = useState(true);
  const [issued, setIssued] = useState<Receipt | null>(null);
  const [dupMessage, setDupMessage] = useState<string | null>(null);
  const [busModalOpen, setBusModalOpen] = useState(false);

  const { data: priceData } = useGetCurrentTripPrice();
  const price = priceData?.data ?? null;

  const { data: busData } = useGetBuses(
    { search: useDebouncedValue(busSearch), isActive: "true", pageSize: 8 },
    { enabled: busOpen && !selectedBus },
  );
  const busResults = busData?.data ?? [];

  const { data: batteryData } = useGetBatteries(
    { search: useDebouncedValue(batterySearch), isActive: "true", pageSize: 8 },
    { enabled: batteryOpen && !batteryName },
  );
  const batteryResults = batteryData?.data ?? [];

  const createReceipt = useCreateReceipt();

  const tripsNum = Math.max(0, parseFloat(trips) || 0);
  const amount = price
    ? String(Math.round(tripsNum * Number(price.amount) * 100) / 100)
    : "0";
  const percentNum = Math.max(
    0,
    Math.min(200, parseInt(batteryPercent, 10) || 0),
  );
  const validTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(timeOut);
  // trips come in half-trip steps (a final one-way run counts as 0.5)
  const validTrips = tripsNum >= 0.5 && (tripsNum * 2) % 1 === 0;
  const canIssue =
    !!selectedBus &&
    validTrips &&
    !!price &&
    batteryName.trim().length > 0 &&
    validTime;

  const issue = (allowDuplicate: boolean) => {
    if (!canIssue || !selectedBus) return;
    setDupMessage(null);
    createReceipt.mutate(
      {
        busId: selectedBus._id,
        batteryName: batteryName.trim(),
        batteryPercent: percentNum,
        voltage: voltage.trim() ? Number(voltage) : undefined,
        timeOut,
        expectedTrips: tripsNum,
        checkIn,
        allowDuplicate,
      },
      {
        onSuccess: (data) => {
          setIssued(data.data ?? null);
        },
        onError: (error) => {
          if (error.response?.status === 409) {
            const data = error.response.data as ApiErrorResponse;
            setDupMessage(data.message);
          }
        },
      },
    );
  };

  const reset = () => {
    setIssued(null);
    setSelectedBus(null);
    setBusSearch("");
    setBatteryName("");
    setBatterySearch("");
    setBatteryPercent("100");
    setVoltage("");
    setTimeOut(nowTimeString());
    setTrips("1");
    setCheckIn(true);
    setDupMessage(null);
  };

  return (
    <>
      <PageMeta title="Generate Receipt | KGR Console" />
      <PageHead
        eyebrow="RECEIPTS"
        title="Generate Receipt"
        subtitle="Issue a daily receipt. The ticket on the right is exactly what prints."
      />

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1fr_440px]">
        {/* form */}
        <div className="rounded-[20px] border border-line bg-white p-6 shadow-[0_12px_30px_rgba(13,31,21,0.05)] sm:p-8">
          {!price && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-solar/40 bg-[#FDF6E3] px-4 py-3.5">
              <TriangleAlert
                size={18}
                className="mt-0.5 flex-none text-solar-700"
              />
              <p className="m-0 text-[13px] font-semibold text-solar-700">
                No trip price is configured, so receipts cannot be issued yet.{" "}
                <Link to="/trip-price" className="underline">
                  Set the trip price first.
                </Link>
              </p>
            </div>
          )}

          <div className="flex flex-col gap-5">
            {/* bus picker */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="gr-bus" className={labelClasses}>
                Bus <span className="text-brand-500">*</span>
              </label>
              {selectedBus ? (
                <div className="flex items-center justify-between rounded-[10px] border border-brand-200 bg-haze px-4 py-3">
                  <span className="text-[16px] font-extrabold text-ink">
                    {selectedBus.number}
                    {selectedBus.driverName && (
                      <span className="ml-2 text-[13px] font-semibold text-fog">
                        {selectedBus.driverName}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBus(null);
                      setBusSearch("");
                    }}
                    className="cursor-pointer border-none bg-transparent text-[13px] font-extrabold text-brand-600 hover:text-brand-500"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <SearchSelect
                  id="gr-bus"
                  placeholder="Type a bus number, e.g. A 37"
                  icon
                  search={busSearch}
                  onSearch={setBusSearch}
                  onOpenChange={setBusOpen}
                  options={busResults.map((bus) => ({
                    key: bus._id,
                    title: bus.number,
                    subtitle: bus.driverName || "",
                  }))}
                  onPick={(key) => {
                    const bus = busResults.find((b) => b._id === key);
                    if (bus) setSelectedBus(bus);
                  }}
                  emptyText="No active bus matches."
                />
              )}
              <button
                type="button"
                onClick={() => setBusModalOpen(true)}
                className="flex w-fit cursor-pointer items-center gap-1.5 border-none bg-transparent p-0 text-[13px] font-extrabold text-brand-600 hover:text-brand-500"
              >
                <Plus size={14} strokeWidth={2.6} /> Register a new bus
              </button>
            </div>

            {/* battery on the bus: picked from the registered fleet so the
                name always matches a real pack */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="gr-battery" className={labelClasses}>
                Battery <span className="text-brand-500">*</span>
              </label>
              {batteryName ? (
                <div className="flex items-center justify-between rounded-[10px] border border-brand-200 bg-haze px-4 py-3">
                  <span className="text-[16px] font-extrabold text-ink">
                    {batteryName}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setBatteryName("");
                      setBatterySearch("");
                    }}
                    className="cursor-pointer border-none bg-transparent text-[13px] font-extrabold text-brand-600 hover:text-brand-500"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <SearchSelect
                  id="gr-battery"
                  placeholder="Search the fleet, e.g. KAMILA 9"
                  icon
                  search={batterySearch}
                  onSearch={setBatterySearch}
                  onOpenChange={setBatteryOpen}
                  options={batteryResults.map((battery) => ({
                    key: battery._id,
                    title: battery.code,
                    subtitle: BATTERY_STATUS_LABEL[battery.status] ?? "",
                  }))}
                  onPick={(key) => {
                    const battery = batteryResults.find((b) => b._id === key);
                    if (battery) setBatteryName(battery.code);
                  }}
                  emptyText="No registered battery matches."
                />
              )}
            </div>

            {/* battery %, voltage, time out */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="gr-percent" className={labelClasses}>
                  Battery % <span className="text-brand-500">*</span>
                </label>
                <input
                  id="gr-percent"
                  type="number"
                  min={0}
                  max={200}
                  value={batteryPercent}
                  onChange={(e) => setBatteryPercent(e.target.value)}
                  className={inputClasses}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="gr-voltage" className={labelClasses}>
                  Voltage
                </label>
                <input
                  id="gr-voltage"
                  type="number"
                  min={0}
                  placeholder="0"
                  value={voltage}
                  onChange={(e) => setVoltage(e.target.value)}
                  className={inputClasses}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="gr-timeout" className={labelClasses}>
                  Time out <span className="text-brand-500">*</span>
                </label>
                <input
                  id="gr-timeout"
                  type="time"
                  value={timeOut}
                  onChange={(e) => setTimeOut(e.target.value)}
                  className={inputClasses}
                />
              </div>
            </div>

            {/* trips */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="gr-trips" className={labelClasses}>
                Expected trips <span className="text-brand-500">*</span>
              </label>
              <input
                id="gr-trips"
                type="number"
                min={0.5}
                max={50}
                step={0.5}
                value={trips}
                onChange={(e) => setTrips(e.target.value)}
                className={inputClasses}
              />
              {price && (
                <span className="text-[12px] font-medium text-fog">
                  {tripsNum || 0} × {fmtNaira(price.amount)} ={" "}
                  <strong className="text-ink">{fmtNaira(amount)}</strong>
                  {trips.trim() !== "" && !validTrips && (
                    <span className="ml-1 text-red-600">
                      · trips go in halves (0.5, 1, 1.5…)
                    </span>
                  )}
                </span>
              )}
            </div>

            {/* check in */}
            <label className="flex cursor-pointer items-center gap-2.5 text-[14px] font-bold text-ink">
              <input
                type="checkbox"
                checked={checkIn}
                onChange={(e) => setCheckIn(e.target.checked)}
                className="h-4 w-4 accent-[#0FA53A]"
              />
              Check the bus in now
            </label>

            {/* duplicate confirmation */}
            {dupMessage && (
              <div className="rounded-xl border border-solar/40 bg-[#FDF6E3] px-4 py-3.5">
                <p className="m-0 text-[13px] font-semibold text-solar-700">
                  {dupMessage}. Issue another one anyway?
                </p>
                <div className="mt-2.5 flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => issue(true)}
                    className="cursor-pointer rounded-lg border-none bg-solar px-4 py-2 text-[13px] font-extrabold text-forest-deep"
                  >
                    Issue anyway
                  </button>
                  <button
                    type="button"
                    onClick={() => setDupMessage(null)}
                    className="cursor-pointer rounded-lg border border-line bg-white px-4 py-2 text-[13px] font-bold text-bark"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {!issued ? (
              <button
                type="button"
                disabled={!canIssue || createReceipt.isPending}
                onClick={() => issue(false)}
                className={cn(
                  "cta-gradient cursor-pointer rounded-[10px] border-none px-8 py-4 text-[15px] font-extrabold text-forest-deep",
                  !canIssue || createReceipt.isPending
                    ? "cursor-not-allowed opacity-50"
                    : "transition-transform hover:scale-[1.02]",
                )}
              >
                {createReceipt.isPending ? "Issuing…" : "Issue receipt →"}
              </button>
            ) : (
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="cta-gradient flex cursor-pointer items-center gap-2 rounded-[10px] border-none px-6 py-3.5 text-[14px] font-extrabold text-forest-deep transition-transform hover:scale-[1.02]"
                >
                  <Printer size={16} /> Print ticket
                </button>
                <button
                  type="button"
                  onClick={reset}
                  className="flex cursor-pointer items-center gap-2 rounded-[10px] border border-line bg-white px-6 py-3.5 text-[14px] font-extrabold text-ink transition-colors hover:border-brand-500"
                >
                  <RotateCcw size={15} /> New receipt
                </button>
              </div>
            )}
          </div>
        </div>

        {/* live ticket */}
        <div className="lg:sticky lg:top-8">
          <TicketCard
            printable
            receipt={issued}
            draft={
              issued
                ? null
                : {
                    busNumber: selectedBus?.number ?? "",
                    batteryName,
                    batteryPercent: percentNum,
                    voltage: voltage.trim() ? Number(voltage) : 0,
                    timeOut,
                    expectedTrips: tripsNum,
                    unitPrice: price?.amount ?? "0",
                    expectedAmount: amount,
                    date: todayString(),
                  }
            }
          />
        </div>
      </div>

      <Modal
        title="Register a bus"
        open={busModalOpen}
        onClose={() => setBusModalOpen(false)}
      >
        <BusForm onDone={() => setBusModalOpen(false)} />
      </Modal>
    </>
  );
}
