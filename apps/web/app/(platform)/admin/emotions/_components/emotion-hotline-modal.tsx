'use client';

import * as React from 'react';
import {
  Clock,
  Globe,
  Loader2,
  Phone,
  PhoneCall,
  ShieldAlert,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import {
  CreateEmergencyHotlineDTO,
  EmergencyHotlineDTO,
} from '@/models/emotion/adminInterventionDTO';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hotline: EmergencyHotlineDTO | null;
  onSubmit: (dto: CreateEmergencyHotlineDTO) => Promise<void>;
  loading?: boolean;
};

export const WEEK_DAYS: { value: number; short: string; label: string }[] = [
  { value: 1, short: 'T2', label: 'Thứ 2' },
  { value: 2, short: 'T3', label: 'Thứ 3' },
  { value: 3, short: 'T4', label: 'Thứ 4' },
  { value: 4, short: 'T5', label: 'Thứ 5' },
  { value: 5, short: 'T6', label: 'Thứ 6' },
  { value: 6, short: 'T7', label: 'Thứ 7' },
  { value: 7, short: 'CN', label: 'Chủ Nhật' },
];

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];
const DEFAULT_TIMEZONE = 'Asia/Ho_Chi_Minh';

export const formatDaysOfWeek = (days?: number[]): string => {
  const sorted = Array.from(new Set(days ?? []))
    .filter((d) => d >= 1 && d <= 7)
    .sort((a, b) => a - b);

  if (!sorted.length || sorted.length === 7) return 'Hàng ngày';

  const isContiguous = sorted.every(
    (day, idx) => idx === 0 || day === sorted[idx - 1] + 1,
  );

  if (isContiguous && sorted.length >= 2) {
    const first = WEEK_DAYS.find((d) => d.value === sorted[0])?.label;
    const last = WEEK_DAYS.find(
      (d) => d.value === sorted[sorted.length - 1],
    )?.label;
    if (first && last) return `${first} - ${last}`;
  }

  return sorted
    .map((value) => WEEK_DAYS.find((d) => d.value === value)?.short ?? '')
    .filter(Boolean)
    .join(', ');
};

export const formatOperatingHoursSummary = (
  startTime: string,
  endTime: string,
  days?: number[],
): string => {
  const dayText = formatDaysOfWeek(days);
  return `${startTime} - ${endTime} (${dayText})`;
};

export function EmotionHotlineModal({
  open,
  onOpenChange,
  hotline,
  onSubmit,
  loading,
}: Props) {
  const isEditing = Boolean(hotline);

  const [organizationName, setOrganizationName] = React.useState('');
  const [hotlineNumber, setHotlineNumber] = React.useState('');
  const [is247, setIs247] = React.useState(true);
  const [startTime, setStartTime] = React.useState('08:00');
  const [endTime, setEndTime] = React.useState('20:00');
  const [daysOfWeek, setDaysOfWeek] = React.useState<number[]>(ALL_DAYS);
  const [timezone, setTimezone] = React.useState(DEFAULT_TIMEZONE);
  const [operatingHours, setOperatingHours] = React.useState('24/7');
  const [operatingHoursTouched, setOperatingHoursTouched] =
    React.useState(false);
  const [displayNote, setDisplayNote] = React.useState(
    '24/7 (Tất cả các ngày trong tuần)',
  );
  const [description, setDescription] = React.useState('');
  const [websiteUrl, setWebsiteUrl] = React.useState('');
  const [displayOrder, setDisplayOrder] = React.useState(1);
  const [isPrimary, setIsPrimary] = React.useState(false);
  const [isActive, setIsActive] = React.useState(true);

  React.useEffect(() => {
    if (!open) return;

    if (hotline) {
      setOrganizationName(hotline.organizationName || '');
      setHotlineNumber(hotline.hotlineNumber || '');
      const h247 = hotline.is247 ?? hotline.operatingHoursConfig?.is247 ?? true;
      const initialStart = hotline.operatingHoursConfig?.startTime || '08:00';
      const initialEnd = hotline.operatingHoursConfig?.endTime || '20:00';
      const initialDays = hotline.operatingHoursConfig?.daysOfWeek?.length
        ? Array.from(new Set(hotline.operatingHoursConfig.daysOfWeek))
            .filter((d) => d >= 1 && d <= 7)
            .sort((a, b) => a - b)
        : ALL_DAYS;
      const autoSummary = h247
        ? '24/7'
        : formatOperatingHoursSummary(initialStart, initialEnd, initialDays);

      setIs247(h247);
      setStartTime(initialStart);
      setEndTime(initialEnd);
      setDaysOfWeek(initialDays);
      setTimezone(hotline.operatingHoursConfig?.timezone || DEFAULT_TIMEZONE);
      setOperatingHours(hotline.operatingHours || autoSummary);
      setOperatingHoursTouched(
        Boolean(hotline.operatingHours && hotline.operatingHours !== autoSummary),
      );
      setDisplayNote(
        hotline.operatingHoursConfig?.displayNote ||
          (h247 ? '24/7 (Tất cả các ngày trong tuần)' : ''),
      );
      setDescription(hotline.description || '');
      setWebsiteUrl(hotline.websiteUrl || '');
      setDisplayOrder(hotline.displayOrder ?? 1);
      setIsPrimary(hotline.isPrimary ?? false);
      setIsActive(hotline.isActive ?? true);
    } else {
      setOrganizationName('');
      setHotlineNumber('');
      setIs247(true);
      setStartTime('08:00');
      setEndTime('20:00');
      setDaysOfWeek(ALL_DAYS);
      setTimezone(DEFAULT_TIMEZONE);
      setOperatingHours('24/7');
      setOperatingHoursTouched(false);
      setDisplayNote('24/7 (Tất cả các ngày trong tuần)');
      setDescription('');
      setWebsiteUrl('');
      setDisplayOrder(1);
      setIsPrimary(false);
      setIsActive(true);
    }
  }, [hotline, open]);

  const handleToggle247 = (checked: boolean) => {
    setIs247(checked);
    setOperatingHoursTouched(false);
    if (checked) {
      setOperatingHours('24/7');
      if (!displayNote.trim() || displayNote.includes(' - ')) {
        setDisplayNote('24/7 (Tất cả các ngày trong tuần)');
      }
    } else {
      setOperatingHours(
        formatOperatingHoursSummary(startTime, endTime, daysOfWeek),
      );
      if (displayNote === '24/7 (Tất cả các ngày trong tuần)') {
        setDisplayNote('');
      }
    }
  };

  const handleTimeChange = (field: 'start' | 'end', value: string) => {
    const nextStart = field === 'start' ? value : startTime;
    const nextEnd = field === 'end' ? value : endTime;
    if (field === 'start') setStartTime(value);
    else setEndTime(value);

    if (!operatingHoursTouched) {
      setOperatingHours(
        formatOperatingHoursSummary(nextStart, nextEnd, daysOfWeek),
      );
    }
  };

  const handleToggleDay = (dayValue: number) => {
    setDaysOfWeek((prev) => {
      const exists = prev.includes(dayValue);
      if (exists && prev.length === 1) return prev; // Keep at least 1 day selected
      const next = exists
        ? prev.filter((item) => item !== dayValue)
        : [...prev, dayValue].sort((a, b) => a - b);

      if (!operatingHoursTouched) {
        setOperatingHours(
          formatOperatingHoursSummary(startTime, endTime, next),
        );
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizationName.trim() || !hotlineNumber.trim()) return;

    const normalizedDays = Array.from(new Set(daysOfWeek))
      .filter((d) => d >= 1 && d <= 7)
      .sort((a, b) => a - b);
    const fallbackHours = is247
      ? '24/7'
      : formatOperatingHoursSummary(startTime, endTime, normalizedDays);

    const dto: CreateEmergencyHotlineDTO = {
      organizationName: organizationName.trim(),
      hotlineNumber: hotlineNumber.trim(),
      is247,
      operatingHours: operatingHours.trim() || fallbackHours,
      operatingHoursConfig: {
        is247,
        ...(is247
          ? {}
          : {
              startTime,
              endTime,
              daysOfWeek: normalizedDays,
            }),
        timezone: timezone || DEFAULT_TIMEZONE,
        displayNote: displayNote.trim() || undefined,
      },
      description: description.trim() || undefined,
      websiteUrl: websiteUrl.trim() || undefined,
      displayOrder: Number(displayOrder) || 1,
      isPrimary,
      isActive,
    };

    await onSubmit(dto);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 bg-white p-0 shadow-2xl sm:max-w-3xl">
        {/* FIXED HEADER */}
        <div className="shrink-0 border-b border-slate-100 bg-linear-to-r from-sky-50 via-white to-white px-6 py-4 pr-12">
          <DialogHeader className="space-y-1 border-0 bg-transparent p-0 text-left">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-100 bg-sky-50 text-sky-600 shadow-2xs">
                <PhoneCall className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
                  {isEditing ? 'Cập nhật Hotline' : 'Thêm Đường Dây Nóng'}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-slate-500">
                  Đường dây nóng khẩn cấp hỗ trợ người dùng khi gặp khủng hoảng
                  tâm lý hoặc cảm xúc tiêu cực kéo dài.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          {/* BODY */}
          <div className="min-w-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto px-6 py-5 text-sm">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              {/* LEFT: THÔNG TIN CHÍNH */}
              <div className="min-w-0 space-y-3.5 md:col-span-6">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="min-w-0 space-y-1.5">
                    <Label
                      htmlFor="hotline-org"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Tên Đơn vị / Tổ chức{' '}
                      <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="hotline-org"
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      placeholder="Hotline Ngày Mai..."
                      required
                      className="h-10 rounded-xl border-slate-200 text-xs"
                    />
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <Label
                      htmlFor="hotline-number"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Số điện thoại khẩn cấp{' '}
                      <span className="text-rose-500">*</span>
                    </Label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input
                        id="hotline-number"
                        value={hotlineNumber}
                        onChange={(e) => setHotlineNumber(e.target.value)}
                        placeholder="096 306 1414"
                        required
                        className="h-10 rounded-xl border-slate-200 pl-9 font-mono text-xs font-semibold"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="hotline-description"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Mô tả tóm tắt dịch vụ
                  </Label>
                  <Textarea
                    id="hotline-description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Tư vấn tâm lý, hỗ trợ giải tỏa áp lực và ngăn ngừa khủng hoảng..."
                    rows={4}
                    className="resize-none rounded-xl border-slate-200 text-xs leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="min-w-0 space-y-1.5 sm:col-span-8">
                    <Label
                      htmlFor="hotline-website"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Website chính thức (URL)
                    </Label>
                    <div className="relative">
                      <Globe className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input
                        id="hotline-website"
                        type="url"
                        value={websiteUrl}
                        onChange={(e) => setWebsiteUrl(e.target.value)}
                        placeholder="https://duongdaynongngaymai.vn"
                        className="h-9 rounded-xl border-slate-200 pl-9 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="min-w-0 space-y-1.5 sm:col-span-4">
                    <Label
                      htmlFor="hotline-order"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Thứ tự hiển thị
                    </Label>
                    <Input
                      id="hotline-order"
                      type="number"
                      min={1}
                      value={displayOrder}
                      onChange={(e) =>
                        setDisplayOrder(Math.max(1, Number(e.target.value) || 1))
                      }
                      className="h-9 rounded-xl border-slate-200 text-center font-mono text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* RIGHT: KHUNG GIỜ HOẠT ĐỘNG */}
              <div className="flex min-w-0 flex-col justify-between gap-3 rounded-2xl border border-sky-100 bg-sky-50/50 p-4 md:col-span-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-900">
                      <Clock className="h-4 w-4 shrink-0 text-sky-600" />
                      <span>Khung giờ hoạt động</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Switch
                        id="hotline-247"
                        checked={is247}
                        onCheckedChange={handleToggle247}
                      />
                      <Label
                        htmlFor="hotline-247"
                        className="cursor-pointer text-xs font-medium whitespace-nowrap text-slate-700"
                      >
                        Trực 24/7
                      </Label>
                    </div>
                  </div>

                  {is247 ? (
                    <div className="rounded-xl border border-sky-100 bg-white/80 px-3 py-2.5 text-[11px] leading-relaxed text-sky-800">
                      Đường dây nóng hoạt động liên tục <strong>24/7</strong>{' '}
                      (múi giờ <code className="font-mono">{timezone}</code>).
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <Label
                            htmlFor="hotline-start-time"
                            className="text-[11px] font-medium text-slate-600"
                          >
                            Giờ mở cửa
                          </Label>
                          <Input
                            id="hotline-start-time"
                            type="time"
                            value={startTime}
                            onChange={(e) =>
                              handleTimeChange('start', e.target.value)
                            }
                            className="h-9 rounded-xl border-slate-200 bg-white font-mono text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label
                            htmlFor="hotline-end-time"
                            className="text-[11px] font-medium text-slate-600"
                          >
                            Giờ đóng cửa
                          </Label>
                          <Input
                            id="hotline-end-time"
                            type="time"
                            value={endTime}
                            onChange={(e) =>
                              handleTimeChange('end', e.target.value)
                            }
                            className="h-9 rounded-xl border-slate-200 bg-white font-mono text-xs"
                          />
                        </div>
                      </div>

                      {/* 7 DAY-OF-WEEK TOGGLES (ISO 1..7) */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label className="text-[11px] font-medium text-slate-600">
                            Ngày hoạt động trong tuần
                          </Label>
                          <span className="text-[10px] font-medium text-sky-700">
                            {formatDaysOfWeek(daysOfWeek)}
                          </span>
                        </div>
                        <div className="grid grid-cols-7 gap-1">
                          {WEEK_DAYS.map((day) => {
                            const active = daysOfWeek.includes(day.value);
                            return (
                              <button
                                key={day.value}
                                type="button"
                                onClick={() => handleToggleDay(day.value)}
                                title={day.label}
                                aria-pressed={active}
                                className={cn(
                                  'h-8 rounded-lg border text-[11px] font-semibold transition',
                                  active
                                    ? 'border-sky-600 bg-sky-600 text-white shadow-2xs'
                                    : 'border-slate-200 bg-white text-slate-500 hover:border-sky-300 hover:text-sky-700',
                                )}
                              >
                                {day.short}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* AUTO-GENERATED OPERATING HOURS PREVIEW (EDITABLE) */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <Label
                            htmlFor="hotline-operating-hours"
                            className="text-[11px] font-medium text-slate-600"
                          >
                            Chuỗi lịch trực hiển thị
                          </Label>
                          {operatingHoursTouched && (
                            <button
                              type="button"
                              onClick={() => {
                                setOperatingHoursTouched(false);
                                setOperatingHours(
                                  formatOperatingHoursSummary(
                                    startTime,
                                    endTime,
                                    daysOfWeek,
                                  ),
                                );
                              }}
                              className="text-[10px] font-medium text-sky-600 hover:underline"
                            >
                              Tự động tạo lại
                            </button>
                          )}
                        </div>
                        <Input
                          id="hotline-operating-hours"
                          value={operatingHours}
                          onChange={(e) => {
                            setOperatingHours(e.target.value);
                            setOperatingHoursTouched(true);
                          }}
                          placeholder="13:00 - 20:30 (Thứ 4 - Chủ Nhật)"
                          className="h-9 rounded-xl border-slate-200 bg-white text-xs font-medium"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <Label
                    htmlFor="hotline-display-note"
                    className="text-[11px] font-medium text-slate-600"
                  >
                    Ghi chú hiển thị cho người dùng (displayNote)
                  </Label>
                  <Input
                    id="hotline-display-note"
                    value={displayNote}
                    onChange={(e) => setDisplayNote(e.target.value)}
                    placeholder="Miễn phí, trực 24/7 trên toàn quốc."
                    className="h-9 rounded-xl border-slate-200 bg-white text-xs"
                  />
                </div>
              </div>
            </div>

            {/* OPTIONS BAR */}
            <div className="flex flex-col gap-2.5 rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="hotline-primary"
                  checked={isPrimary}
                  onCheckedChange={(checked) => setIsPrimary(Boolean(checked))}
                />
                <Label
                  htmlFor="hotline-primary"
                  className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-800"
                >
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                  Hotline ưu tiên hàng đầu (Primary)
                </Label>
              </div>

              <div className="flex items-center space-x-2">
                <Switch
                  id="hotline-active-toggle"
                  checked={isActive}
                  onCheckedChange={setIsActive}
                />
                <Label
                  htmlFor="hotline-active-toggle"
                  className="cursor-pointer text-xs font-medium text-slate-700"
                >
                  {isActive ? 'Đang kích hoạt' : 'Tạm tắt'}
                </Label>
              </div>
            </div>
          </div>

          {/* FIXED FOOTER */}
          <div className="shrink-0 border-t border-slate-100 bg-slate-50/80 px-6 py-3.5">
            <DialogFooter className="flex-row items-center justify-end gap-2 border-0 bg-transparent p-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={loading}
                className="rounded-xl border-slate-200 bg-white text-xs"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={
                  loading || !organizationName.trim() || !hotlineNumber.trim()
                }
                className="rounded-xl bg-sky-600 px-5 text-xs font-semibold text-white shadow-sm hover:bg-sky-700"
              >
                {loading && (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                )}
                {isEditing ? 'Lưu Thay Đổi' : 'Thêm Hotline'}
              </Button>
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
