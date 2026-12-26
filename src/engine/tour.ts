export interface TourRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface TourStep {
  id: string;
  selector: string;
  title: string;
  description: string;
}

export interface TooltipPlacementOptions {
  tooltipWidth?: number;
  tooltipHeight?: number;
  margin?: number;
  gap?: number;
}

export interface TooltipPlacement {
  placement: 'top' | 'bottom';
  top: number;
  left: number;
  width: number;
  maxWidth: number;
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'hero-elo',
    selector: '[data-tour="hero-elo"]',
    title: 'Điểm ELO & Tên Hạng',
    description:
      'Chơi đúng và nhanh để leo Hạng không giới hạn. Độ khó đề tự điều chỉnh theo trình độ của bạn.',
  },
  {
    id: 'adaptive-cta',
    selector: '[data-tour="adaptive-cta"]',
    title: 'Luyện Thích Ứng',
    description:
      'Chưa biết chọn trò nào? Bấm đây để app tự dồn câu vào các dạng bạn đang chậm hoặc hay sai nhất.',
  },
  {
    id: 'duration-picker',
    selector: '[data-tour="duration-picker"]',
    title: 'Thời lượng & Zen Mode',
    description:
      'Chọn 60s / 90s để đua tốc độ, hoặc Zen · ∞ khi muốn luyện sâu không áp lực thời gian.',
  },
  {
    id: 'input-mode',
    selector: '[data-tour="input-mode"]',
    title: 'Cách bấm Thường / Tức thì',
    description:
      "Bật 'Tức thì' để bấm đủ chữ số là tự chốt, khỏi cần bấm OK — tăng tốc phản xạ cực nhanh.",
  },
  {
    id: 'category-tabs',
    selector: '[data-tour="category-tabs"]',
    title: 'Thanh 5 nhóm kỹ năng',
    description:
      '19 trò chia gọn theo Phản xạ, Giải mắt, Logic, HSG & Tin và Trí nhớ. Vuốt ngang để chọn nhóm.',
  },
  {
    id: 'mode-guide-btn',
    selector: '[data-tour="mode-guide-btn"]',
    title: 'Cách rèn đúng',
    description:
      'Chạm nút ? trên bất kỳ trò nào để xem mẹo rèn đúng mục tiêu (vd: ước lượng thay vì tính hết).',
  },
];

export function computeTooltipPlacement(
  rect: TourRect,
  viewportW: number,
  viewportH: number,
  options: TooltipPlacementOptions = {}
): TooltipPlacement {
  const margin = options.margin ?? 12;
  const gap = options.gap ?? 14;
  const tooltipHeight = options.tooltipHeight ?? 196;
  const desiredWidth = options.tooltipWidth ?? 340;

  const maxWidth = Math.max(0, viewportW - margin * 2);
  const width = Math.min(desiredWidth, maxWidth);

  const centerX = rect.left + rect.width / 2;
  const rawLeft = centerX - width / 2;
  const maxLeft = Math.max(margin, viewportW - width - margin);
  const left = Math.min(Math.max(margin, rawLeft), maxLeft);

  const centerY = rect.top + rect.height / 2;
  const placement: 'top' | 'bottom' = centerY <= viewportH / 2 ? 'bottom' : 'top';

  const maxTop = Math.max(margin, viewportH - tooltipHeight - margin);
  const rawTop =
    placement === 'bottom'
      ? rect.top + rect.height + gap
      : rect.top - tooltipHeight - gap;
  const top = Math.min(Math.max(margin, rawTop), maxTop);

  return {
    placement,
    top,
    left,
    width,
    maxWidth,
  };
}
