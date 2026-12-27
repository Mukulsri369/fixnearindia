import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Loader2, Plus, Upload, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCategories } from "@/lib/categories.functions";
import { createRepairRequest, uploadRepairImage } from "@/lib/repairs.functions";
import { createCustomerAsset, getMyAssets } from "@/lib/assets.functions";
import { INDIA_STATES, citiesForState } from "@/lib/india-locations";
import { SEGMENTS } from "@/lib/technician-catalog";
import { CATEGORY_BRANDS } from "@/lib/equipment-brands";
import { categorySlugsForCatalogCategories } from "@/lib/category-mapping";

const categoriesQueryOptions = () =>
  queryOptions({
    queryKey: ["categories"],
    queryFn: () => getCategories(),
  });

const assetsQueryOptions = () =>
  queryOptions({
    queryKey: ["my-assets"],
    queryFn: () => getMyAssets(),
  });

export const Route = createFileRoute("/_authenticated/new-request")({
  head: () => ({
    meta: [
      { title: "New Repair Request — FixNear India" },
      { name: "description", content: "Create a new repair request and get matched with nearby technicians." },
      { property: "og:title", content: "New Repair Request — FixNear India" },
      { property: "og:description", content: "Create a repair request for one of your registered assets." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(categoriesQueryOptions()),
      context.queryClient.ensureQueryData(assetsQueryOptions()),
    ]),
  component: NewRequestPage,
});

function NewRequestPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: categories } = useSuspenseQuery(categoriesQueryOptions());
  const { data: assets } = useSuspenseQuery(assetsQueryOptions());
  const doCreate = useServerFn(createRepairRequest);
  const doCreateAsset = useServerFn(createCustomerAsset);
  const doUpload = useServerFn(uploadRepairImage);
  const [isLoading, setIsLoading] = useState(false);
  const [mode, setMode] = useState<"choose" | "create">("choose");
  const [assetSource, setAssetSource] = useState<"existing" | "new">(assets.length > 0 ? "existing" : "new");
  const [images, setImages] = useState<{ file: File; preview: string }[]>([]);

  const [catalogPick, setCatalogPick] = useState({
    segmentId: "",
    catalogCategory: "",
    equipment: "",
    brand: "",
    customBrand: "",
    model: "",
  });

  const [form, setForm] = useState({
    assetId: "",
    title: "",
    brand: "",
    model: "",
    categoryId: "",
    issueDescription: "",
    pincode: "",
    city: "",
    district: "",
    state: "",
    address: "",
    preferredVisitTime: "",
    priority: "medium",
  });

  const previewsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const previews = previewsRef.current;
    return () => {
      for (const url of previews) URL.revokeObjectURL(url);
      previews.clear();
    };
  }, []);

  const selectedSegment = useMemo(
    () => SEGMENTS.find((s) => s.id === catalogPick.segmentId) ?? null,
    [catalogPick.segmentId],
  );
  const selectedCatalogCategory = useMemo(
    () => selectedSegment?.categories.find((c) => c.name === catalogPick.catalogCategory) ?? null,
    [selectedSegment, catalogPick.catalogCategory],
  );
  const brandOptions = useMemo(() => {
    if (!catalogPick.catalogCategory) return [];
    return CATEGORY_BRANDS[catalogPick.catalogCategory] ?? [];
  }, [catalogPick.catalogCategory]);

  const mappedDbCategory = useMemo(() => {
    if (!catalogPick.catalogCategory) return null;
    const slugs = categorySlugsForCatalogCategories([catalogPick.catalogCategory]);
    for (const slug of slugs) {
      const found = categories.find((c: any) => c.slug === slug);
      if (found) return found;
    }
    return categories.find((c: any) => c.slug === "others") ?? categories[0] ?? null;
  }, [catalogPick.catalogCategory, categories]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const files = Array.from(e.target.files);
    const remaining = Math.max(0, 4 - images.length);
    const newImages = files.slice(0, remaining).map((file) => {
      const preview = URL.createObjectURL(file);
      previewsRef.current.add(preview);
      return { file, preview };
    });
    if (newImages.length > 0) setImages((prev) => [...prev, ...newImages]);
    e.target.value = "";
  };

  const removeImage = (index: number) => {
    setImages((prev) => {
      const target = prev[index];
      if (target) {
        URL.revokeObjectURL(target.preview);
        previewsRef.current.delete(target.preview);
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const selectAsset = (assetId: string) => {
    const asset = assets.find((item) => item.id === assetId);
    if (!asset) return;
    setForm((current) => ({
      ...current,
      assetId,
      categoryId: asset.category_id,
      brand: asset.brand ?? "",
      model: asset.model ?? "",
      title: current.title || `${asset.name} repair`,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      let targetAssetId = form.assetId;
      let targetCategoryId = form.categoryId;
      let targetBrand = form.brand;
      let targetModel = form.model;
      let targetSegment: string | undefined;
      let targetEquipment: string | undefined;

      if (assetSource === "new") {
        if (!catalogPick.segmentId || !catalogPick.catalogCategory || !catalogPick.equipment) {
          toast.error("Please select segment, category, and equipment.");
          setIsLoading(false);
          return;
        }
        if (!mappedDbCategory) {
          toast.error("Could not map the selected category.");
          setIsLoading(false);
          return;
        }
        const resolvedBrand =
          catalogPick.brand === "__other__" ? catalogPick.customBrand.trim() : catalogPick.brand.trim();
        const assetName = [resolvedBrand, catalogPick.equipment].filter(Boolean).join(" ") || catalogPick.equipment;

        const createdAsset = await doCreateAsset({
          data: {
            name: assetName.slice(0, 120),
            categoryId: mappedDbCategory.id,
            brand: resolvedBrand || undefined,
            model: catalogPick.model.trim() || undefined,
            segment: catalogPick.segmentId,
            equipmentType: catalogPick.equipment,
          },
        });
        targetAssetId = createdAsset.id;
        targetCategoryId = mappedDbCategory.id;
        targetBrand = resolvedBrand;
        targetModel = catalogPick.model.trim();
        targetSegment = catalogPick.segmentId;
        targetEquipment = catalogPick.equipment;
        await queryClient.invalidateQueries({ queryKey: ["my-assets"] });
      }

      if (!targetAssetId || !targetCategoryId) {
        toast.error("Please select or register an asset.");
        setIsLoading(false);
        return;
      }

      const { requestId } = await doCreate({
        data: {
          assetId: targetAssetId,
          title: form.title,
          brand: targetBrand,
          model: targetModel,
          segment: targetSegment,
          equipmentType: targetEquipment,
          categoryId: targetCategoryId,
          issueDescription: form.issueDescription,
          pincode: form.pincode,
          city: form.city,
          district: form.district || undefined,
          state: form.state,
          address: form.address,
          preferredVisitTime: form.preferredVisitTime || undefined,
          priority: form.priority as "low" | "medium" | "high" | "urgent",
        },
      });

      for (const image of images) {
        const base64 = await fileToBase64(image.file);
        await doUpload({
          data: {
            requestId,
            base64Image: base64,
            fileName: image.file.name,
            contentType: image.file.type,
          },
        });
      }

      toast.success("Repair request created");
      navigate({ to: "/requests" });
    } catch (err: any) {
      toast.error(err.message || "Failed to create request");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <Link
          to="/dashboard"
          className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to dashboard
        </Link>

        {mode === "choose" ? (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="grid gap-4 sm:grid-cols-2"
          >
            <Card className="glass-card flex flex-col">
              <CardHeader>
                <div className="brand-badge flex h-12 w-12 items-center justify-center rounded-xl text-primary-foreground">
                  <Plus className="h-6 w-6" />
                </div>
                <CardTitle className="mt-4 text-xl">Create repair request</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Pick your equipment, describe the problem, and get matched with verified technicians near you.
                </p>
              </CardHeader>
              <CardContent className="mt-auto">
                <Button className="w-full" onClick={() => setMode("create")}>
                  Create repair request
                </Button>
              </CardContent>
            </Card>

            <Card className="glass-card flex flex-col">
              <CardHeader>
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                  <Users className="h-6 w-6" />
                </div>
                <CardTitle className="mt-4 text-xl">See nearby technicians</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Browse verified technicians in your city for your repair category and contact them directly.
                </p>
              </CardHeader>
              <CardContent className="mt-auto">
                <Link to="/nearby-technicians">
                  <Button variant="outline" className="w-full">
                    See nearby technicians
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
          >
            <Card className="glass-card">
              <CardHeader className="text-center">
                <div className="brand-badge mx-auto flex h-12 w-12 items-center justify-center rounded-xl text-primary-foreground">
                  <Plus className="h-6 w-6" />
                </div>
                <CardTitle className="mt-4 text-2xl">Create a Repair Request</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Select a saved appliance or pick a new one by Segment → Category → Equipment → Brand.
                </p>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-6">
                  {assets.length > 0 && (
                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-border/70 bg-muted/40 p-1">
                      <button
                        type="button"
                        onClick={() => setAssetSource("existing")}
                        className={`rounded-lg px-3 py-2 text-sm font-medium transition-all ${
                          assetSource === "existing"
                            ? "bg-background text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Saved asset ({assets.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setAssetSource("new")}
                        className={`rounded-lg px-3 py-2 text-sm font-medium transition-all ${
                          assetSource === "new"
                            ? "bg-background text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        New equipment
                      </button>
                    </div>
                  )}

                  {assetSource === "existing" && assets.length > 0 ? (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="asset">Asset</Label>
                        <Select required value={form.assetId} onValueChange={selectAsset}>
                          <SelectTrigger id="asset">
                            <SelectValue placeholder="Select a registered asset" />
                          </SelectTrigger>
                          <SelectContent>
                            {assets.map((asset) => (
                              <SelectItem key={asset.id} value={asset.id}>
                                {asset.name}
                                {asset.brand ? ` — ${asset.brand}${asset.model ? ` ${asset.model}` : ""}` : ""}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                          <span>Only your registered assets appear here.</span>
                          <Link to="/assets" className="font-medium text-primary hover:underline">
                            Manage assets
                          </Link>
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="brand">Brand</Label>
                          <Input id="brand" placeholder="Samsung" value={form.brand} readOnly />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="model">Model</Label>
                          <Input id="model" placeholder="WA70N4260SS" value={form.model} readOnly />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="glass-card space-y-4 rounded-xl p-4">
                      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                        Equipment details (automatically saved to My Assets)
                      </p>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="segment">Segment</Label>
                          <Select
                            value={catalogPick.segmentId}
                            onValueChange={(segmentId) =>
                              setCatalogPick({
                                segmentId,
                                catalogCategory: "",
                                equipment: "",
                                brand: "",
                                customBrand: "",
                                model: "",
                              })
                            }
                          >
                            <SelectTrigger id="segment">
                              <SelectValue placeholder="Home / Business / Industrial" />
                            </SelectTrigger>
                            <SelectContent>
                              {SEGMENTS.map((seg) => (
                                <SelectItem key={seg.id} value={seg.id}>
                                  {seg.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="catalog-category">Category</Label>
                          <Select
                            disabled={!selectedSegment}
                            value={catalogPick.catalogCategory}
                            onValueChange={(catalogCategory) =>
                              setCatalogPick((prev) => ({
                                ...prev,
                                catalogCategory,
                                equipment: "",
                                brand: "",
                                customBrand: "",
                              }))
                            }
                          >
                            <SelectTrigger id="catalog-category">
                              <SelectValue
                                placeholder={selectedSegment ? "Select category" : "Select segment first"}
                              />
                            </SelectTrigger>
                            <SelectContent>
                              {(selectedSegment?.categories ?? []).map((cat) => (
                                <SelectItem key={cat.name} value={cat.name}>
                                  {cat.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="equipment">Equipment</Label>
                          <Select
                            disabled={!selectedCatalogCategory}
                            value={catalogPick.equipment}
                            onValueChange={(equipment) => {
                              setCatalogPick((prev) => ({ ...prev, equipment }));
                              setForm((curr) => ({
                                ...curr,
                                title: curr.title || `${equipment} repair`,
                              }));
                            }}
                          >
                            <SelectTrigger id="equipment">
                              <SelectValue
                                placeholder={
                                  selectedCatalogCategory ? "Select equipment" : "Select category first"
                                }
                              />
                            </SelectTrigger>
                            <SelectContent>
                              {(selectedCatalogCategory?.equipment ?? []).map((item) => (
                                <SelectItem key={item} value={item}>
                                  {item}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="pick-brand">Brand</Label>
                          <Select
                            disabled={!catalogPick.catalogCategory}
                            value={catalogPick.brand}
                            onValueChange={(brand) => setCatalogPick((prev) => ({ ...prev, brand }))}
                          >
                            <SelectTrigger id="pick-brand">
                              <SelectValue placeholder="Select brand" />
                            </SelectTrigger>
                            <SelectContent>
                              {brandOptions.map((brand) => (
                                <SelectItem key={brand} value={brand}>
                                  {brand}
                                </SelectItem>
                              ))}
                              <SelectItem value="__other__">Other brand</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        {catalogPick.brand === "__other__" && (
                          <div className="space-y-2">
                            <Label htmlFor="custom-brand">Custom brand</Label>
                            <Input
                              id="custom-brand"
                              placeholder="Enter brand name"
                              value={catalogPick.customBrand}
                              onChange={(e) =>
                                setCatalogPick((prev) => ({ ...prev, customBrand: e.target.value }))
                              }
                            />
                          </div>
                        )}
                        <div className="space-y-2">
                          <Label htmlFor="pick-model">Model (optional)</Label>
                          <Input
                            id="pick-model"
                            placeholder="e.g., FTKM50TV"
                            value={catalogPick.model}
                            onChange={(e) => setCatalogPick((prev) => ({ ...prev, model: e.target.value }))}
                          />
                        </div>
                      </div>

                      {mappedDbCategory ? (
                        <p className="text-xs text-muted-foreground">
                          Matched service category: <span className="font-medium text-foreground">{mappedDbCategory.name}</span>
                        </p>
                      ) : null}
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="title">Title</Label>
                    <Input
                      id="title"
                      placeholder="e.g., Split AC not cooling properly"
                      required
                      minLength={5}
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="description">Issue Description</Label>
                    <Textarea
                      id="description"
                      placeholder="Describe the issue in detail (min 20 characters)..."
                      required
                      minLength={20}
                      rows={5}
                      value={form.issueDescription}
                      onChange={(e) => setForm({ ...form, issueDescription: e.target.value })}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-2">
                      <Label htmlFor="state">State</Label>
                      <Select
                        required
                        value={form.state}
                        onValueChange={(value) => setForm({ ...form, state: value, city: "" })}
                      >
                        <SelectTrigger id="state">
                          <SelectValue placeholder="Select state" />
                        </SelectTrigger>
                        <SelectContent>
                          {INDIA_STATES.map((s) => (
                            <SelectItem key={s} value={s}>
                              {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="city">City</Label>
                      <Select
                        required
                        value={form.city}
                        onValueChange={(value) => setForm({ ...form, city: value })}
                      >
                        <SelectTrigger id="city" disabled={!form.state}>
                          <SelectValue placeholder={form.state ? "Select city" : "State first"} />
                        </SelectTrigger>
                        <SelectContent>
                          {citiesForState(form.state).map((c) => (
                            <SelectItem key={c} value={c}>
                              {c}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="district">District (optional)</Label>
                      <Input
                        id="district"
                        placeholder="e.g., Gautam Buddha Nagar"
                        value={form.district}
                        onChange={(e) => setForm({ ...form, district: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="pincode">Pincode</Label>
                      <Input
                        id="pincode"
                        placeholder="201301"
                        required
                        minLength={6}
                        maxLength={10}
                        value={form.pincode}
                        onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="address">Address</Label>
                    <Textarea
                      id="address"
                      placeholder="Your full address for the technician visit"
                      rows={3}
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="preferredTime">Preferred Visit Time</Label>
                      <Input
                        id="preferredTime"
                        type="datetime-local"
                        value={form.preferredVisitTime}
                        onChange={(e) => setForm({ ...form, preferredVisitTime: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="priority">Priority</Label>
                      <Select
                        value={form.priority}
                        onValueChange={(value) => setForm({ ...form, priority: value })}
                      >
                        <SelectTrigger id="priority">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="low">Low</SelectItem>
                          <SelectItem value="medium">Medium</SelectItem>
                          <SelectItem value="high">High</SelectItem>
                          <SelectItem value="urgent">Urgent</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="images">Photos (optional, max 4)</Label>
                    <div className="flex flex-wrap gap-3">
                      {images.map((image, i) => (
                        <div key={i} className="relative h-24 w-24 overflow-hidden rounded-lg border">
                          <img src={image.preview} alt="Preview" className="h-full w-full object-cover" />
                          <button
                            type="button"
                            onClick={() => removeImage(i)}
                            aria-label="Remove image"
                            className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white transition-transform hover:scale-110 active:scale-95"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                      {images.length < 4 && (
                        <label className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border hover:bg-accent">
                          <Upload className="h-5 w-5 text-muted-foreground" />
                          <span className="mt-1 text-xs text-muted-foreground">Add</span>
                          <input
                            id="images"
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            onChange={handleImageChange}
                          />
                        </label>
                      )}
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={
                      isLoading ||
                      (assetSource === "existing"
                        ? !form.assetId
                        : !catalogPick.segmentId || !catalogPick.catalogCategory || !catalogPick.equipment)
                    }
                  >
                    {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    Create Request
                  </Button>
                </form>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </div>
    </div>
  );
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}