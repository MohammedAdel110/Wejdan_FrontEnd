import { Injectable } from '@angular/core';
import type { AppLanguage } from '../i18n';
import {
  type FormattedNotification,
  type NotificationCategory,
  type NotificationDto,
  NotificationTypes,
} from './notification.models';

type ParamsMap = Readonly<Record<string, string>>;

const ORDER_STATUS_LABELS: Readonly<Record<string, { readonly en: string; readonly ar: string }>> =
  {
    pending: { en: 'Pending', ar: 'قيد الانتظار' },
    confirmed: { en: 'Confirmed', ar: 'تم التأكيد' },
    inprogress: { en: 'In Progress', ar: 'قيد التنفيذ' },
    ready: { en: 'Ready for Shipping', ar: 'جاهز للشحن' },
    shipped: { en: 'Shipped', ar: 'تم الشحن' },
    delivered: { en: 'Delivered', ar: 'تم التسليم' },
    cancelled: { en: 'Cancelled', ar: 'ملغي' },
  };

const PAYMENT_METHOD_LABELS: Readonly<
  Record<string, { readonly en: string; readonly ar: string }>
> = {
  online: { en: 'Online Payment', ar: 'دفع إلكتروني' },
  cod: { en: 'Cash on Delivery', ar: 'الدفع عند الاستلام' },
};

const PAYMENT_PURPOSE_LABELS: Readonly<
  Record<string, { readonly en: string; readonly ar: string }>
> = {
  full: { en: 'Full payment', ar: 'سداد كامل' },
  deposit: { en: 'Commission deposit', ar: 'عربون اللوحة المخصصة' },
  balance: { en: 'Remaining balance', ar: 'سداد المبلغ المتبقي' },
  refund: { en: 'Refund', ar: 'استرداد' },
};

/**
 * Pure, testable client-side notification formatter mapping every backend
 * `NotificationTypes` constant and its `paramsJson` keys into natural English
 * and Arabic messages (with Western digits) and safe localized app routes.
 */
@Injectable({ providedIn: 'root' })
export class NotificationFormatterService {
  format(
    notification: Pick<NotificationDto, 'type' | 'paramsJson' | 'link' | 'title' | 'body'>,
    lang: AppLanguage,
  ): FormattedNotification {
    const params = this.parseParams(notification.paramsJson);
    const isAr = lang === 'ar';
    const resolvedLink = this.resolveLink(notification.link, lang);
    const category = this.resolveCategory(notification.type);

    const get = (key: string, fallback = ''): string => {
      const value = params[key.toLowerCase()];
      return value && value.trim().length > 0 ? value.trim() : fallback;
    };

    switch (notification.type) {
      case NotificationTypes.OrderCreated: {
        const orderNumber = get('orderNumber');
        const total = this.formatAmount(get('total'), lang);
        const method = this.localizePaymentMethod(get('method'), lang);
        return {
          title: isAr ? 'طلب جديد' : 'New Order Received',
          body: isAr
            ? `تم استلام الطلب رقم ${orderNumber} بقيمة ${total} (${method}).`
            : `Order ${orderNumber} was placed for ${total} (${method}).`,
          category,
          resolvedLink,
        };
      }

      case NotificationTypes.OrderStatusChanged: {
        const orderNumber = get('orderNumber');
        const status = this.localizeOrderStatus(get('status'), lang);
        return {
          title: isAr ? 'تحديث حالة الطلب' : 'Order Status Updated',
          body: isAr
            ? `تم تحديث حالة الطلب رقم ${orderNumber} إلى «${status}».`
            : `Order ${orderNumber} status is now ${status}.`,
          category,
          resolvedLink,
        };
      }

      case NotificationTypes.PaymentConfirmed: {
        const orderNumber = get('orderNumber');
        const amount = this.formatAmount(get('amount'), lang);
        const purpose = this.localizePaymentPurpose(get('purpose'), lang);
        return {
          title: isAr ? 'تم تأكيد الدفع' : 'Payment Confirmed',
          body: isAr
            ? purpose
              ? `تم تأكيد ${purpose} بقيمة ${amount} للطلب رقم ${orderNumber}.`
              : `تم تأكيد دفعة بقيمة ${amount} للطلب رقم ${orderNumber}.`
            : purpose
              ? `${purpose} of ${amount} was confirmed for order ${orderNumber}.`
              : `Payment of ${amount} was confirmed for order ${orderNumber}.`,
          category,
          resolvedLink,
        };
      }

      case NotificationTypes.PaymentAnomaly: {
        const reasonCode = get('reasonCode');
        const amount = this.formatAmount(get('amount'), lang);
        return {
          title: isAr ? 'تنبيه مراجعة دفع' : 'Payment Anomaly Detected',
          body: isAr
            ? `تم رصد حالة دفع غير مطابقة (${reasonCode}) بقيمة ${amount} تتطلب المراجعة.`
            : `A payment anomaly (${reasonCode}) of ${amount} requires studio review.`,
          category,
          resolvedLink,
        };
      }

      case NotificationTypes.CommissionSubmitted: {
        const shortId = this.shortenId(get('requestId'));
        return {
          title: isAr ? 'طلب لوحة مخصصة جديد' : 'New Custom Commission Request',
          body: isAr
            ? `تم استلام طلب لوحة مخصصة جديد (${shortId}) جاهز للمراجعة والتسعير.`
            : `A new custom commission request (${shortId}) is ready for review.`,
          category,
          resolvedLink,
        };
      }

      case NotificationTypes.QuoteReceived: {
        const price = this.formatAmount(get('price'), lang);
        const days = get('days');
        const version = get('version');
        return {
          title: isAr ? 'عرض سعر لطلبك المخصص' : 'New Commission Quote Received',
          body: isAr
            ? version
              ? `وصل عرض السعر رقم ${version} بقيمة ${price} ومدة تنفيذ تقديرية ${days} يوماً.`
              : `وصل عرض سعر جديد لطلبك بقيمة ${price} ومدة تنفيذ تقديرية ${days} يوماً.`
            : version
              ? `Quote v${version} is ready for ${price} with an estimated duration of ${days} days.`
              : `You received a quote for ${price} with an estimated duration of ${days} days.`,
          category,
          resolvedLink,
        };
      }

      case NotificationTypes.CustomerFlagged: {
        const customerName = get('customerName');
        const reason = get('reason');
        return {
          title: isAr ? 'تم تمييز حساب عميل للمراجعة' : 'Customer Flagged for Review',
          body: isAr
            ? `تم تمييز حساب العميل (${customerName}) للمراجعة: ${reason}`
            : `Customer ${customerName} was flagged for review: ${reason}`,
          category,
          resolvedLink,
        };
      }

      case NotificationTypes.BannedCustomerOpenOrders: {
        const customerName = get('customerName');
        const count = get('openOrdersCount', '0');
        return {
          title: isAr ? 'عميل محظور لديه طلبات مفتوحة' : 'Banned Customer Has Open Orders',
          body: isAr
            ? `تم حظر العميل (${customerName}) ولا يزال لديه ${count} طلب مفتوح يتطلب قراراً.`
            : `Customer ${customerName} was banned with ${count} open order(s) requiring review.`,
          category,
          resolvedLink,
        };
      }

      default: {
        const fallbackTitle =
          notification.title?.trim() || (isAr ? 'إشعار جديد' : 'Gallery Update');
        const fallbackBody =
          notification.body?.trim() ||
          (isAr ? 'لديك تحديث جديد في حسابك.' : 'You have a new update in your account.');
        return {
          title: fallbackTitle,
          body: fallbackBody,
          category,
          resolvedLink,
        };
      }
    }
  }

  /**
   * Safely normalizes a backend internal path (e.g. `/account/orders/{id}`)
   * and prefixes the active language (`/:lang/...`). Rejects external URLs,
   * protocol-relative URLs, or malformed targets.
   */
  resolveLink(rawLink: string | null | undefined, lang: AppLanguage): string | null {
    if (!rawLink) {
      return null;
    }

    const trimmed = rawLink.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('://')) {
      return null;
    }

    // Strip any existing `/en` or `/ar` prefix to avoid double prefixing
    const withoutLang = trimmed.replace(/^\/(?:en|ar)(?=\/|$)/i, '');
    const normalized = withoutLang.startsWith('/') ? withoutLang : `/${withoutLang}`;
    return `/${lang}${normalized === '/' ? '' : normalized}`;
  }

  parseParams(paramsJson: string | null | undefined): ParamsMap {
    if (!paramsJson || !paramsJson.trim()) {
      return {};
    }

    try {
      const parsed: unknown = JSON.parse(paramsJson);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return {};
      }

      const map: Record<string, string> = {};
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        if (value === null || value === undefined) {
          continue;
        }
        map[key.toLowerCase()] = typeof value === 'string' ? value : String(value);
      }
      return map;
    } catch {
      return {};
    }
  }

  private resolveCategory(type: string): NotificationCategory {
    if (type.startsWith('order.')) {
      return 'order';
    }
    if (type.startsWith('payment.')) {
      return 'payment';
    }
    if (type.startsWith('commission.')) {
      return 'commission';
    }
    if (type.startsWith('customer.')) {
      return 'governance';
    }
    return 'general';
  }

  private formatAmount(raw: string, lang: AppLanguage): string {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      return raw ? `${raw} ${lang === 'ar' ? 'ج.م' : 'EGP'}` : '';
    }

    const formattedNumber = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: Number.isInteger(parsed) ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(parsed);

    return lang === 'ar' ? `${formattedNumber} ج.م` : `EGP ${formattedNumber}`;
  }

  private localizeOrderStatus(rawStatus: string, lang: AppLanguage): string {
    const entry = ORDER_STATUS_LABELS[rawStatus.toLowerCase()];
    if (entry) {
      return lang === 'ar' ? entry.ar : entry.en;
    }
    return rawStatus;
  }

  private localizePaymentMethod(rawMethod: string, lang: AppLanguage): string {
    const entry = PAYMENT_METHOD_LABELS[rawMethod.toLowerCase()];
    if (entry) {
      return lang === 'ar' ? entry.ar : entry.en;
    }
    return rawMethod;
  }

  private localizePaymentPurpose(rawPurpose: string, lang: AppLanguage): string {
    const entry = PAYMENT_PURPOSE_LABELS[rawPurpose.toLowerCase()];
    if (entry) {
      return lang === 'ar' ? entry.ar : entry.en;
    }
    return '';
  }

  private shortenId(rawId: string): string {
    if (!rawId) {
      return '';
    }
    return rawId.length > 8 ? `#${rawId.slice(0, 8).toUpperCase()}` : `#${rawId.toUpperCase()}`;
  }
}
