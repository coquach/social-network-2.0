'use client';

import { AiAssistantPolicy, type PolicyBlockBannerState } from '@repo/shared';
import { Check, RotateCcw, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';

interface AssistantPolicyBannerProps {
  bannerState: PolicyBlockBannerState;
  showRetryAfterGrant: boolean;
  userAiPolicy?: string;
  isUpdatingProfile: boolean;
  isResponding: boolean;
  onToggleFullPolicy: (enabled: boolean) => Promise<void>;
  onRetryPrompt: () => void;
}

export function AssistantPolicyBanner({
  bannerState,
  showRetryAfterGrant,
  userAiPolicy,
  isUpdatingProfile,
  isResponding,
  onToggleFullPolicy,
  onRetryPrompt,
}: AssistantPolicyBannerProps) {
  if (showRetryAfterGrant) {
    return (
      <div className="mt-3 p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/30 text-xs">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-medium text-emerald-900 dark:text-emerald-200 truncate">
              Đã bật chế độ Đầy đủ tính năng
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={isResponding}
            className="h-7 px-2.5 text-xs gap-1 shrink-0 cursor-pointer"
            onClick={onRetryPrompt}
          >
            <RotateCcw size={12} />
            <span>Thử lại câu hỏi vừa rồi</span>
          </Button>
        </div>
      </div>
    );
  }

  if (!bannerState) return null;

  return (
    <div className="mt-3 p-3 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-gradient-to-r from-indigo-50/90 to-purple-50/90 dark:from-indigo-950/40 dark:to-purple-950/40 text-xs">
      <div className="flex items-start gap-2.5">
        <Sparkles className="h-4 w-4 text-indigo-500 shrink-0 mt-0.5" />
        <div className="flex-1 space-y-1">
          {bannerState === 'user_restricted' ? (
            <>
              <p className="font-semibold text-indigo-950 dark:text-indigo-200">
                Chế độ Riêng tư tối đa đang bật
              </p>
              <p className="text-slate-600 dark:text-slate-400 leading-normal">
                AI cần quyền Đầy đủ tính năng để tìm kiếm dữ liệu cá nhân hoặc hỗ trợ bạn thực hiện các thao tác.
              </p>
              <div className="pt-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-indigo-900 dark:text-indigo-200">
                  Cho phép trợ lý truy cập dữ liệu
                </span>
                <Switch
                  checked={userAiPolicy === AiAssistantPolicy.FULL}
                  disabled={isUpdatingProfile}
                  aria-label="Cho phép Trợ lý AI truy cập dữ liệu"
                  onCheckedChange={(enabled) => {
                    void onToggleFullPolicy(enabled);
                  }}
                />
              </div>
            </>
          ) : (
            <>
              <p className="font-semibold text-indigo-950 dark:text-indigo-200">
                Quyền truy cập dữ liệu cá nhân tạm thời bị hạn chế
              </p>
              <p className="text-slate-600 dark:text-slate-400 leading-normal">
                Hệ thống đang tạm giới hạn truy cập thông tin cá nhân để bảo vệ an toàn. Bạn có thể thử lại sau ít phút.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
