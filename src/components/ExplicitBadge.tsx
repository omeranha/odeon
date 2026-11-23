import { useT } from '../i18n'

export function ExplicitBadge() {
  const t = useT()
  return (
    <span title={t('common.explicit')} aria-label={t('common.explicit')} className="ml-2 rounded-sm bg-white/60 px-1 align-middle text-[10px] font-bold text-black">
      E
    </span>
  )
}
