import React, { useRef, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  Link2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BANNER_IMAGE_PRESETS, FESTIVAL_BANNER_TEMPLATES } from '../data/seedProducts';
import { useStore } from '../context/StoreContext';
import {
  deleteBannerById,
  saveBanner,
  seedDefaultBannersToFirestore,
  toggleBannerActive,
} from '../services/marketplaceService';
import { CATEGORIES, type CategoryName, type PromoBanner } from '../types';
import { sanitizeId } from '../utils/format';
import {
  MAX_BANNER_IMAGE_CHARS,
  uploadMarketplaceImage,
} from '../utils/imageUpload';

type BannerDraft = Omit<PromoBanner, 'createdAt' | 'updatedAt'>;
type ImageSourceMode = 'gallery' | 'preset' | 'url';

const EMPTY_BANNER_IMAGE = BANNER_IMAGE_PRESETS[0].url;

function isDataImageUrl(url: string): boolean {
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(url.trim());
}

function isValidBannerImagePath(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > MAX_BANNER_IMAGE_CHARS) return false;
  if (isDataImageUrl(trimmed)) return true;
  if (trimmed.length > 2000) return false;
  return (
    trimmed.startsWith('/src/assets/images/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

function inferImageSourceMode(image: string): ImageSourceMode {
  const trimmed = image.trim();
  if (isDataImageUrl(trimmed)) return 'gallery';
  if (BANNER_IMAGE_PRESETS.some((p) => p.url === trimmed)) return 'preset';
  return 'url';
}

export const AdminBannerManager: React.FC = () => {
  const { banners, bannersLoading, notify } = useStore();

  const [editingBanner, setEditingBanner] = useState<BannerDraft | null>(null);
  const [isNewBanner, setIsNewBanner] = useState(false);
  const [imageSourceMode, setImageSourceMode] = useState<ImageSourceMode>('preset');
  const [galleryPosterInfo, setGalleryPosterInfo] = useState<{
    width: number;
    height: number;
    sizeKB: number;
    fileName: string;
  } | null>(null);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [isDraggingPoster, setIsDraggingPoster] = useState(false);
  const [saving, setSaving] = useState(false);
  const [seedingDefaults, setSeedingDefaults] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [imageLoadErrors, setImageLoadErrors] = useState<Record<string, boolean>>({});

  const modalFileInputRef = useRef<HTMLInputElement | null>(null);
  const quickGalleryInputRef = useRef<HTMLInputElement | null>(null);

  const activeCount = banners.filter((b) => b.isActive).length;

  const openNewBannerModal = (
    template?: (typeof FESTIVAL_BANNER_TEMPLATES)[number],
    initialImage?: string
  ) => {
    const chosenImage = initialImage ?? template?.image ?? EMPTY_BANNER_IMAGE;
    setIsNewBanner(true);
    setImageSourceMode(initialImage && isDataImageUrl(initialImage) ? 'gallery' : inferImageSourceMode(chosenImage));
    if (!initialImage) setGalleryPosterInfo(null);
    setEditingBanner({
      id: `banner_${Date.now()}`,
      eyebrow: template?.eyebrow ?? 'Festival Special Offer',
      title: template?.title ?? '',
      subtitle: template?.subtitle ?? '',
      ctaLabel: template?.ctaLabel ?? 'Shop Festival Deals',
      targetCategory: template?.targetCategory ?? 'All',
      dealsOnly: template?.dealsOnly ?? true,
      promoCode: template?.promoCode ?? '',
      image: chosenImage,
      isActive: true,
      sortOrder: 0,
    });
  };

  const openEditBannerModal = (banner: PromoBanner) => {
    setIsNewBanner(false);
    setImageSourceMode(inferImageSourceMode(banner.image));
    setGalleryPosterInfo(null);
    setEditingBanner({
      id: banner.id,
      eyebrow: banner.eyebrow ?? '',
      title: banner.title,
      subtitle: banner.subtitle,
      ctaLabel: banner.ctaLabel,
      targetCategory: banner.targetCategory,
      dealsOnly: Boolean(banner.dealsOnly),
      promoCode: banner.promoCode ?? '',
      image: banner.image,
      isActive: Boolean(banner.isActive),
      sortOrder: Number.isFinite(banner.sortOrder) ? banner.sortOrder : 1,
    });
  };

  const handleGalleryFileSelected = async (file: File | undefined, openModalIfClosed = false) => {
    if (!file) return;
    setUploadingPoster(true);
    try {
      const uploaded = await uploadMarketplaceImage(file, 'banners', 'banner');
      setGalleryPosterInfo({
        width: uploaded.width,
        height: uploaded.height,
        sizeKB: uploaded.sizeKB,
        fileName: file.name,
      });
      setImageSourceMode(uploaded.storedInCloud ? 'url' : 'gallery');
      if (editingBanner && !openModalIfClosed) {
        setEditingBanner((prev) => (prev ? { ...prev, image: uploaded.url } : prev));
      } else {
        openNewBannerModal(undefined, uploaded.url);
      }
      notify(
        uploaded.storedInCloud
          ? `Poster uploaded to cloud storage (${uploaded.sizeKB} KB)`
          : `Poster ready from gallery (${uploaded.sizeKB} KB)`
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not process poster image';
      notify(message, 'error');
    } finally {
      setUploadingPoster(false);
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBanner) return;

    const title = editingBanner.title.trim();
    const subtitle = editingBanner.subtitle.trim();
    const ctaLabel = editingBanner.ctaLabel.trim();
    const image = editingBanner.image.trim();

    if (title.length < 3 || title.length > 120) {
      notify('Banner headline must be between 3 and 120 characters', 'error');
      return;
    }
    if (subtitle.length < 5 || subtitle.length > 280) {
      notify('Banner description must be between 5 and 280 characters', 'error');
      return;
    }
    if (ctaLabel.length < 2 || ctaLabel.length > 40) {
      notify('Button text must be between 2 and 40 characters', 'error');
      return;
    }
    if (!isValidBannerImagePath(image)) {
      notify('Please upload a poster from your gallery, choose a preset, or enter a valid https:// image URL', 'error');
      return;
    }

    const safeId = sanitizeId(editingBanner.id);
    setSaving(true);
    try {
      await saveBanner(
        {
          ...editingBanner,
          id: safeId,
          eyebrow: editingBanner.eyebrow?.trim().slice(0, 60),
          title,
          subtitle,
          ctaLabel,
          promoCode: editingBanner.promoCode?.trim().toUpperCase().slice(0, 24),
          image,
          sortOrder: Math.min(999, Math.max(0, Math.round(Number(editingBanner.sortOrder || 0)))),
        },
        isNewBanner
      );
      setImageLoadErrors((prev) => {
        if (!prev[safeId]) return prev;
        const next = { ...prev };
        delete next[safeId];
        return next;
      });
      notify(isNewBanner ? 'Banner published to storefront' : 'Banner updated');
      setEditingBanner(null);
      setGalleryPosterInfo(null);
    } finally {
      setSaving(false);
    }
  };

  const handleImportDefaults = async () => {
    setSeedingDefaults(true);
    try {
      const count = await seedDefaultBannersToFirestore();
      notify(`Imported ${count} default storefront banners`);
    } finally {
      setSeedingDefaults(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Storefront Banners &amp; Festival Deals
          </h2>
          <p className="text-sm text-slate-600">
            {activeCount > 0
              ? `${activeCount} live banner${activeCount > 1 ? 's' : ''} active on the Home hero carousel (${banners.length} total saved).`
              : 'No live custom banners active right now — Home page is showing the 3 default storefront slides.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <input
            ref={quickGalleryInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              void handleGalleryFileSelected(file, true);
            }}
          />
          {banners.length === 0 && (
            <button
              type="button"
              disabled={seedingDefaults}
              onClick={handleImportDefaults}
              className="px-4 py-2.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-4 h-4 text-[#FC8019]" />
              {seedingDefaults ? 'Importing...' : 'Import Default Slides (3)'}
            </button>
          )}
          <button
            type="button"
            disabled={uploadingPoster}
            onClick={() => quickGalleryInputRef.current?.click()}
            className="px-4 py-2.5 border border-slate-300 bg-white hover:border-[#FC8019] hover:bg-orange-50/50 text-slate-800 text-xs font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ImagePlus className="w-4 h-4 text-[#FC8019]" />
            {uploadingPoster ? 'Processing Poster...' : 'Upload Poster from Gallery'}
          </button>
          <button
            type="button"
            onClick={() => openNewBannerModal()}
            className="px-4 py-2.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Festival / Deal Banner
          </button>
        </div>
      </section>

      {/* 1-Click Festival Templates */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#FC8019]" />
            Quick Festival &amp; Deal Templates (click to customize and publish)
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {FESTIVAL_BANNER_TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => openNewBannerModal(tpl)}
              className="text-left p-3.5 rounded-xl border border-slate-200 hover:border-[#FC8019] hover:bg-orange-50/40 transition-colors cursor-pointer flex items-center gap-3"
            >
              <img
                src={tpl.image}
                alt={tpl.label}
                referrerPolicy="no-referrer"
                className="w-16 h-12 rounded-lg object-cover bg-slate-100 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">{tpl.label}</p>
                <p className="text-xs text-slate-500 truncate">{tpl.eyebrow}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Saved Banners List */}
      {bannersLoading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          Loading promotional banners...
        </div>
      ) : banners.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <ImageIcon className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="space-y-1">
            <p className="text-base font-bold text-slate-900">No custom banners saved yet</p>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Create a Diwali, Holi, Weekend Sale, or Grocery deal banner above—it will appear on your Home page immediately once published.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {banners.map((b) => {
            const hasImgError = imageLoadErrors[b.id];
            return (
              <article
                key={b.id}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-video bg-slate-100 overflow-hidden">
                    {!hasImgError ? (
                      <img
                        src={b.image}
                        alt={b.title}
                        referrerPolicy="no-referrer"
                        onError={() => setImageLoadErrors((prev) => ({ ...prev, [b.id]: true }))}
                        className={`w-full h-full object-cover transition-opacity ${
                          b.isActive ? 'opacity-100' : 'opacity-50 grayscale'
                        }`}
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-slate-400 bg-slate-100">
                        <ImageIcon className="w-7 h-7" />
                        <span className="text-xs font-medium">Image preview unavailable</span>
                      </div>
                    )}
                  </div>

                  <div className="p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                      <span className="font-semibold text-slate-700">
                        Order #{b.sortOrder} ·{' '}
                        <span className={b.isActive ? 'text-emerald-700' : 'text-slate-500'}>
                          {b.isActive ? 'Live on Home' : 'Paused'}
                        </span>
                      </span>
                      {b.promoCode && (
                        <span className="font-mono font-bold text-[#FC8019]">Code: {b.promoCode}</span>
                      )}
                    </div>

                    {b.eyebrow && (
                      <p className="text-xs font-semibold text-[#FC8019] truncate">{b.eyebrow}</p>
                    )}

                    <h3 className="font-display text-base font-bold text-slate-900 leading-snug line-clamp-2">
                      {b.title}
                    </h3>

                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">{b.subtitle}</p>

                    <p className="text-xs text-slate-500 pt-1">
                      Button: <strong className="text-slate-800">{b.ctaLabel}</strong> · Opens:{' '}
                      <strong className="text-slate-800">
                        {b.targetCategory}
                        {b.dealsOnly ? ' (Deals)' : ''}
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between gap-2 bg-slate-50/50">
                  <button
                    type="button"
                    disabled={busyId === b.id}
                    onClick={async () => {
                      setBusyId(b.id);
                      try {
                        await toggleBannerActive(b.id, !b.isActive);
                        notify(b.isActive ? 'Banner paused on Home page' : 'Banner is now live on Home page');
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      b.isActive
                        ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                    }`}
                  >
                    {b.isActive ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        Live
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        Paused
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditBannerModal(b)}
                      className="px-3 py-2 text-xs font-semibold text-slate-700 hover:text-[#FC8019] hover:bg-orange-50 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>

                    {confirmDeleteId === b.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={async () => {
                            setBusyId(b.id);
                            try {
                              await deleteBannerById(b.id);
                              setConfirmDeleteId(null);
                              notify('Banner deleted', 'info');
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="px-2.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(b.id)}
                        className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        aria-label={`Delete ${b.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Banner Modal */}
      {editingBanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-display text-xl font-bold text-slate-900">
                {isNewBanner ? 'Create Festival / Deal Banner' : 'Edit Banner'}
              </h2>
              <button
                type="button"
                onClick={() => setEditingBanner(null)}
                aria-label="Close banner editor"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Live Mini Preview */}
            <div className="border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12 bg-slate-50/70">
              <div className="sm:col-span-7 p-4 flex flex-col justify-center space-y-1.5">
                <p className="text-xs font-semibold text-[#FC8019] truncate">
                  {editingBanner.eyebrow?.trim() || 'Storefront Promotion'}
                  {editingBanner.promoCode?.trim()
                    ? ` · Code: ${editingBanner.promoCode.trim().toUpperCase()}`
                    : ''}
                </p>
                <p className="font-display text-base font-extrabold text-slate-900 leading-snug line-clamp-2">
                  {editingBanner.title.trim() || 'Your festival deal headline appears here'}
                </p>
                <p className="text-xs text-slate-600 line-clamp-2">
                  {editingBanner.subtitle.trim() ||
                    'Add a short offer description so customers know what discount or menu combo is live.'}
                </p>
                <div className="pt-1">
                  <span className="inline-block px-3.5 py-1.5 bg-[#FC8019] text-white text-xs font-bold rounded-lg">
                    {editingBanner.ctaLabel.trim() || 'Shop Now'}
                  </span>
                </div>
              </div>
              <div className="sm:col-span-5 bg-slate-200 min-h-[130px] relative">
                {isValidBannerImagePath(editingBanner.image) ? (
                  <img
                    src={editingBanner.image}
                    alt="Banner preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover sm:absolute sm:inset-0"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-slate-500 p-4">
                    Select or enter an image
                  </div>
                )}
              </div>
            </div>

            <form onSubmit={handleSaveBanner} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Festival / Campaign Label (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={editingBanner.eyebrow || ''}
                    onChange={(e) =>
                      setEditingBanner({ ...editingBanner, eyebrow: e.target.value })
                    }
                    placeholder="e.g., Diwali Dhamaka Deal"
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Promo Code Tag (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={editingBanner.promoCode || ''}
                    onChange={(e) =>
                      setEditingBanner({
                        ...editingBanner,
                        promoCode: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="e.g., NCE10 or FRESH50"
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg font-mono text-sm uppercase"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Banner Headline
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={120}
                    value={editingBanner.title}
                    onChange={(e) => setEditingBanner({ ...editingBanner, title: e.target.value })}
                    placeholder="e.g., Flat 20% Off Festive Biryani, Paneer & Mithai Combos"
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Offer Description
                  </label>
                  <textarea
                    rows={2}
                    required
                    minLength={5}
                    maxLength={280}
                    value={editingBanner.subtitle}
                    onChange={(e) =>
                      setEditingBanner({ ...editingBanner, subtitle: e.target.value })
                    }
                    placeholder="Describe the offer, minimum order, or festival menu specials..."
                    className="w-full p-3 border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Button Text
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={40}
                    value={editingBanner.ctaLabel}
                    onChange={(e) =>
                      setEditingBanner({ ...editingBanner, ctaLabel: e.target.value })
                    }
                    placeholder="e.g., Shop Festival Deals"
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Opens Category When Clicked
                  </label>
                  <select
                    value={editingBanner.targetCategory}
                    onChange={(e) =>
                      setEditingBanner({
                        ...editingBanner,
                        targetCategory: e.target.value as CategoryName | 'All',
                      })
                    }
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="All">All Menu &amp; Grocery</option>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Display Order (0 shows first)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    required
                    value={editingBanner.sortOrder}
                    onChange={(e) =>
                      setEditingBanner({ ...editingBanner, sortOrder: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg font-mono text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Poster Image Source
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                    {(
                      [
                        { id: 'gallery', label: 'Gallery Upload', icon: Upload },
                        { id: 'preset', label: 'Presets', icon: ImageIcon },
                        { id: 'url', label: 'Image URL', icon: Link2 },
                      ] as const
                    ).map((mode) => {
                      const ModeIcon = mode.icon;
                      const active = imageSourceMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setImageSourceMode(mode.id)}
                          className={`h-8 px-2 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <ModeIcon className="w-3.5 h-3.5 text-[#FC8019]" />
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <input
                    ref={modalFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      void handleGalleryFileSelected(file, false);
                    }}
                  />

                  {imageSourceMode === 'gallery' && (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingPoster(true);
                      }}
                      onDragLeave={() => setIsDraggingPoster(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingPoster(false);
                        const droppedFile = e.dataTransfer.files?.[0];
                        void handleGalleryFileSelected(droppedFile, false);
                      }}
                      className={`rounded-xl border-2 border-dashed p-4 transition-colors ${
                        isDraggingPoster
                          ? 'border-[#FC8019] bg-orange-50'
                          : 'border-slate-300 bg-slate-50/70'
                      }`}
                    >
                      {isDataImageUrl(editingBanner.image) ? (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={editingBanner.image}
                              alt="Uploaded banner poster"
                              className="w-20 h-12 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                                <Check className="w-3.5 h-3.5 shrink-0" />
                                Gallery poster attached
                              </p>
                              <p className="text-[11px] text-slate-600 truncate tabular-nums">
                                {galleryPosterInfo
                                  ? `${galleryPosterInfo.fileName} · ${galleryPosterInfo.width}×${galleryPosterInfo.height} · ${galleryPosterInfo.sizeKB} KB`
                                  : `Custom uploaded poster (${Math.max(1, Math.round((editingBanner.image.length * 3) / 4 / 1024))} KB)`}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={uploadingPoster}
                              onClick={() => modalFileInputRef.current?.click()}
                              className="px-3 py-1.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              {uploadingPoster ? 'Optimizing...' : 'Change Poster'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setGalleryPosterInfo(null);
                                setImageSourceMode('preset');
                                setEditingBanner({ ...editingBanner, image: EMPTY_BANNER_IMAGE });
                              }}
                              className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              Use Preset
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-orange-100 text-[#FC8019] flex items-center justify-center shrink-0">
                              <ImagePlus className="w-5 h-5" />
                            </div>
                            <div>
                              <p className="text-xs font-bold text-slate-900">
                                Choose a festival or deal poster from your phone/PC gallery
                              </p>
                              <p className="text-[11px] text-slate-500">
                                Supports JPG, PNG, WebP · Auto-compressed for fast Home carousel loading
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={uploadingPoster}
                            onClick={() => modalFileInputRef.current?.click()}
                            className="px-4 py-2 bg-[#FC8019] hover:bg-[#E86F0C] disabled:opacity-60 text-white text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            {uploadingPoster ? 'Optimizing Poster...' : 'Choose from Gallery'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {imageSourceMode === 'preset' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {BANNER_IMAGE_PRESETS.map((preset) => {
                        const selected = editingBanner.image === preset.url;
                        return (
                          <button
                            key={preset.url}
                            type="button"
                            onClick={() => {
                              setGalleryPosterInfo(null);
                              setEditingBanner({ ...editingBanner, image: preset.url });
                            }}
                            className={`text-left p-2 rounded-xl border transition-colors cursor-pointer flex items-center gap-2.5 ${
                              selected
                                ? 'border-[#FC8019] bg-orange-50/70'
                                : 'border-slate-200 hover:border-slate-300 bg-white'
                            }`}
                          >
                            <img
                              src={preset.url}
                              alt={preset.label}
                              className="w-14 h-10 rounded-lg object-cover bg-slate-100 shrink-0"
                            />
                            <span className="text-xs font-semibold text-slate-800 line-clamp-2">
                              {preset.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {imageSourceMode === 'url' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Banner Image Path or HTTPS URL
                      </label>
                      <input
                        type="text"
                        maxLength={2000}
                        value={isDataImageUrl(editingBanner.image) ? '' : editingBanner.image}
                        onChange={(e) => {
                          setGalleryPosterInfo(null);
                          setEditingBanner({ ...editingBanner, image: e.target.value });
                        }}
                        placeholder="https://example.com/diwali-deal-poster.jpg"
                        className="w-full h-10 px-3 border border-slate-300 rounded-lg font-mono text-xs"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-6 flex-wrap pt-1">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingBanner.isActive)}
                    onChange={(e) =>
                      setEditingBanner({ ...editingBanner, isActive: e.target.checked })
                    }
                    className="accent-[#FC8019]"
                  />
                  Publish Live on Home Page
                </label>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingBanner.dealsOnly)}
                    onChange={(e) =>
                      setEditingBanner({ ...editingBanner, dealsOnly: e.target.checked })
                    }
                    className="accent-[#FC8019]"
                  />
                  Filter to Deal of the Day items on click
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingBanner(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-[#FC8019] hover:bg-[#E86F0C] disabled:opacity-60 text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  {saving ? 'Saving...' : isNewBanner ? 'Publish Banner' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
