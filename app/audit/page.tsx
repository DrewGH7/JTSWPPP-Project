"use client";
import React, { Suspense, useState, useEffect } from "react";
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight } from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { apiClient } from '@/lib/api/client';
import { hasPermission } from "@/lib/auth/permissions";
import { fetchClientApi } from '@/lib/client-fetch';
import type {
  CameraSnapshot as StoredCameraSnapshot,
  CameraSnapshotPreview,
  SiteSnapshotSummary,
} from '@/lib/types';
import type { Report, Site } from '@/types';

interface AuditResultItem {
  id: number;
  status: string;
  question?: string;
  [key: string]: unknown;
}

interface AuditAnalysis {
  audit_results: AuditResultItem[];
  visual_weather?: string;
  summary_correction?: string;
  [key: string]: unknown;
}

interface AuditResponsePayload {
  status?: string;
  analysis?: AuditAnalysis;
  detail?: string;
  error?: string;
}

const SWPPP_QUESTIONS = [
  "Is the SWPPP posted, accessible, and updated to match current site conditions?",
  "Is the construction entrance functioning and maintained?",
  "Are streets, gutters, and sidewalks free of sediment and from the site?",
  "Is track-out being removed before it becomes significant?",
  "Are perimeter controls installed where needed?",
  "Are perimeter controls intact, maintained, and not bypassed or undermined?",
  "Is the site clear from sediment leaving the site?",
  "Is inlet protection installed where required?",
  "Is inlet protection functioning properly with no clogging or bypassing?",
  "Are drainage channels, swales, or flow paths stable and free of erosion?",
  "Are stockpiles properly contained or covered?",
  "Are stockpiles kept off streets and impervious surfaces?",
  "Are materials stored properly and away from drainage features?",
  "Are disturbed areas stabilized if inactive for 14 days or more?",
  "Are steep slopes or sensitive areas adequately protected?",
  "Are fuels, oils, and chemicals stored properly with secondary containment?",
  "Is the site free of spills or leaks?",
  "Is the concrete/paint/stucco washout properly installed and maintained?",
  "Is site trash contained and dumpsters not overflowing?",
  "Is the site free of loose debris or scattered materials?",
  "Are portable toilets properly secured and placed 10 feet away from gutter, stormdrain inlets, or waterways?",
  "Is the site free of evidence of unauthorized non-stormwater discharges?",
  "If dewatering is occurring, is it being discharged properly?",
  "Have all previously required corrective actions been completed?"
];
 
// Builds the individual 1-24 checklist rows and handles the color-changing logic for the YES/NO/N/A buttons
function AuditCard({ item, index, onUpdate }: { item: AuditResultItem, index: number, onUpdate: (idx: number, status: string) => void }) {
  return (
    <div style ={{ border: "1px solid #e5e7eb", padding: "12px 15px", borderRadius: "8px", backgroundColor: "white", marginBottom: "8px" }}>
      <div style ={{ display: "flex", alignItems: "center", gap: "15px" }}>
      
        {/* Buttons on the left of each card */}
        <div style={{ display: "flex", gap: "5px", flexShrink: 0}}>
          <button onClick={() => onUpdate(index, "YES")} style={{ padding: "4px 12px", fontSize: "12px", cursor: "pointer", borderRadius: "15px", border: "none", fontWeight: "bold", backgroundColor: item.status === "YES" ? "#1f932c" : "#f3f4f6", color: item.status === "YES" ? "white" : "#4b5563" }}>YES</button>
          <button onClick={() => onUpdate(index, "NO")} style={{ padding: "4px 12px", fontSize: "12px", cursor: "pointer", borderRadius: "15px", border: "none", fontWeight: "bold", backgroundColor: item.status === "NO" ? "#ef4444" : "#f3f4f6", color: item.status === "NO" ? "white" : "#4b5563" }}>NO</button>
          <button onClick={() => onUpdate(index, "N/A")} style={{ padding: "4px 12px", fontSize: "12px", cursor: "pointer", borderRadius: "15px", border: "none", fontWeight: "bold", backgroundColor: item.status === "N/A" ? "#6b7280" : "#f3f4f6", color: item.status === "N/A" ? "white" : "#4b5563" }}>N/A</button>
        </div>

        {/* Increments over each question and stylizes them */}
        <div>
          <p style={{ margin: "0", fontSize: "15px", color: "#1f2937" }}>
            <span style={{ color: "#6b7280", marginRight: "8px", fontWeight: "bold" }}>{index + 1}:</span> 
            {item.question}
          </p>
        </div>

      </div>
    </div>
  );
}

function readMetadataString(
  metadata: Record<string, unknown> | undefined,
  key: string,
): string {
  const value = metadata?.[key];
  return typeof value === "string" ? value : "";
}

interface SelectedReportSnapshot extends StoredCameraSnapshot {
  camera_name?: string | null;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve((reader.result as string) || "");
    reader.onerror = () => reject(new Error("Unable to convert snapshot to preview data."));
    reader.readAsDataURL(blob);
  });
}

const AUDIT_SNAPSHOT_PRELOAD_LIMIT = 12;

function preloadSnapshotPreview(url: string): Promise<void> {
  return new Promise((resolve) => {
    const image = new window.Image();
    image.onload = () => resolve();
    image.onerror = () => resolve();
    image.src = url;
  });
}



// This is the layout for the main website
function AuditPageContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const reportId = searchParams.get("report_id")?.trim() ?? "";
  const siteId = searchParams.get("site_id")?.trim() ?? "";
  const [linkedReport, setLinkedReport] = useState<Report | null>(null);
  const [linkedSite, setLinkedSite] = useState<Site | null>(null);
  const [isContextLoading, setIsContextLoading] = useState(true);
  const [contextError, setContextError] = useState("");
  const [fullReport, setFullReport] = useState<AuditAnalysis | null>(null);
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [isAnalyzeHovered, setIsAnalyzeHovered] = useState(false);
  
  // This is the memory for all of the meta data fields 
  const [metaForm, setMetaForm] = useState({
    project_name: "JT-SWPPP Site Alpha",
    date: new Date().toLocaleDateString(),
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    updes_permit_no: "UTR000000",
    weather: "",
    address: "",
    owner: "",
    contractor: "",
    site_contact: "",
    site_contact_number: "",
    other_contact: "",
    other_contact_number: "",
    expiration_date: "",
    jurisdiction: "",
    inspector_name: "Inspector",
    inspector_title: "RSI",
    signature_date: new Date().toLocaleDateString(),
    corrections_description: ""
  });

  // This is the memory for the site images
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [reportSnapshots, setReportSnapshots] = useState<SelectedReportSnapshot[]>([]);
  const [availableSavedSnapshots, setAvailableSavedSnapshots] = useState<CameraSnapshotPreview[]>([]);
  const [isLoadingAvailableSnapshots, setIsLoadingAvailableSnapshots] = useState(false);
  const [availableSnapshotError, setAvailableSnapshotError] = useState("");
  const [savingSnapshotId, setSavingSnapshotId] = useState("");
  const [isLoadingReportSnapshots, setIsLoadingReportSnapshots] = useState(false);
  const [reportSnapshotError, setReportSnapshotError] = useState("");
  const [analysisFeedback, setAnalysisFeedback] = useState("");
  const [isRunningSelectedSnapshotAudit, setIsRunningSelectedSnapshotAudit] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfGenerationFeedback, setPdfGenerationFeedback] = useState("");
  const canPublishReports = Boolean(
    user && hasPermission(user.role, "publish_public_reports")
  );
  const auditNavLinkBaseStyle: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    padding: "10px 14px",
    borderRadius: "8px",
    textDecoration: "none",
    fontSize: "14px",
    fontWeight: 500,
    minWidth: "180px",
    transition: "background-color 0.2s ease, color 0.2s ease",
  };
  const auditBackLinkStyle: React.CSSProperties = {
    ...auditNavLinkBaseStyle,
    backgroundColor: "#e5e7eb",
    color: "#1f2937",
  };
  const auditForwardLinkStyle: React.CSSProperties = {
    ...auditNavLinkBaseStyle,
    backgroundColor: "#e2e8f0",
    color: "#162d38",
  };

  // This is the memory to see if the legal certification button is checked
  const [isCertified, setIsCertified] = useState(false);
  const reportReviewSectionRef = React.useRef<HTMLDivElement | null>(null);


  // Tool to auto-format AI text into a bulleted list
  const formatToBullets = (text: string) => {
    if (!text) return "";
    if (text.includes("•")) return text; // Prevent double-formatting
    
    return text.split(',')
      .map(item => item.trim().replace(/^and\s+/i, '')) // Removes the word "and" if it starts the phrase
      .filter(item => item.length > 0) // Ignores empty spaces
      .map(item => `• ${item.charAt(0).toUpperCase() + item.slice(1)}`) // Capitalizes first letter and adds bullet
      .join('\n'); // Stacks them on new lines
  };

  // This gets the date for us automatically 
  useEffect(() => {
    const now = new Date();
    
    // Formats strictly to Day, Month, Year (example: 3/9/2026)
    const formattedDate = now.toLocaleDateString();

    // Updates only the date fields with the date info
    setMetaForm(prev => ({
      ...prev,
      date: formattedDate,
      signature_date: formattedDate
    }));
  }, []);

  // Keep track of if you are hovering over the choose files button
  const [isUploadingHovered, setIsUploadingHovered] = useState(false);
  const hasAuditContext = Boolean(reportId && siteId && linkedReport && linkedSite && !contextError);
  const selectedReportSnapshotIdSet = React.useMemo(
    () => new Set(reportSnapshots.map((snapshot) => snapshot.id)),
    [reportSnapshots]
  );

  useEffect(() => {
    let isMounted = true;

    // Reaches into the database to grab the specific jobsite details so we can auto-fill the form headers (Address, Contractor, Permit #, etc.)
    const loadAuditContext = async () => {
      if (!reportId || !siteId) {
        if (isMounted) {
          setLinkedReport(null);
          setLinkedSite(null);
          setContextError("Open this workspace from Inspect so the AI flow stays bound to a real report and jobsite.");
          setIsContextLoading(false);
        }
        return;
      }

      setIsContextLoading(true);
      setContextError("");

      try {
        const [site, report] = await Promise.all([
          apiClient.sites.getById(siteId),
          apiClient.reports.getById(reportId),
        ]);

        if (!isMounted) {
          return;
        }

        if (!site || !report) {
          setLinkedReport(null);
          setLinkedSite(null);
          setContextError("The requested report context could not be loaded. Start again from Inspect.");
          return;
        }

        if (report.siteId !== site.id) {
          setLinkedReport(null);
          setLinkedSite(null);
          setContextError("The selected report does not belong to the requested jobsite.");
          return;
        }

        setLinkedReport(report);
        setLinkedSite(site);
        setMetaForm((prev) => ({
          ...prev,
          project_name: report.name || site.name || prev.project_name,
          address: site.location || prev.address,
          owner: readMetadataString(site.metadata, "projectOwner") || prev.owner,
          contractor: readMetadataString(site.metadata, "contractorOfRecord") || prev.contractor,
          site_contact: site.siteContactName || prev.site_contact,
          site_contact_number: site.siteContactPhone || prev.site_contact_number,
          other_contact: readMetadataString(site.metadata, "otherSiteContact") || prev.other_contact,
          other_contact_number:
            readMetadataString(site.metadata, "otherSiteContactPhone") || prev.other_contact_number,
          updes_permit_no: readMetadataString(site.metadata, "updesPermitNumber") || prev.updes_permit_no,
          expiration_date: readMetadataString(site.metadata, "permitExpiration") || prev.expiration_date,
          jurisdiction: readMetadataString(site.metadata, "localJurisdiction") || prev.jurisdiction,
          inspector_title: readMetadataString(site.metadata, "inspectedByTitle") || prev.inspector_title,
        }));
      } catch (error) {
        if (isMounted) {
          setLinkedReport(null);
          setLinkedSite(null);
          setContextError(
            error instanceof Error
              ? error.message
              : "Unable to load the linked report context.",
          );
        }
      } finally {
        if (isMounted) {
          setIsContextLoading(false);
        }
      }
    };

    void loadAuditContext();

    return () => {
      isMounted = false;
    };
  }, [reportId, siteId]);

  useEffect(() => {
    let isMounted = true;

    // Grabs any camera snapshots that were already saved and attached to this specific draft report
    const loadReportSnapshots = async () => {
      if (!hasAuditContext) {
        if (isMounted) {
          setReportSnapshots([]);
          setReportSnapshotError("");
          setIsLoadingReportSnapshots(false);
        }
        return;
      }

      setIsLoadingReportSnapshots(true);
      setReportSnapshotError("");

      try {
        const snapshots = await fetchClientApi<SelectedReportSnapshot[]>(
          `/api/reports/${reportId}/snapshots`
        );

        if (!isMounted) {
          return;
        }

        await Promise.allSettled(
          snapshots.map((snapshot) =>
            preloadSnapshotPreview(`/api/snapshots/${snapshot.id}/content`)
          )
        );

        if (!isMounted) {
          return;
        }

        setReportSnapshots(snapshots);
      } catch (error) {
        if (!isMounted) {
          return;
        }

        setReportSnapshots([]);
        setReportSnapshotError(
          error instanceof Error ? error.message : "Unable to load selected report snapshots."
        );
      } finally {
        if (isMounted) {
          setIsLoadingReportSnapshots(false);
        }
      }
    };

    void loadReportSnapshots();

    return () => {
      isMounted = false;
    };
  }, [hasAuditContext, reportId]);

  useEffect(() => {
    let isMounted = true;

    const loadAvailableSavedSnapshots = async () => {
      if (!hasAuditContext) {
        if (isMounted) {
          setAvailableSavedSnapshots([]);
          setAvailableSnapshotError("");
          setIsLoadingAvailableSnapshots(false);
        }
        return;
      }

      setIsLoadingAvailableSnapshots(true);
      setAvailableSnapshotError("");

      try {
        const snapshotSummary = await fetchClientApi<SiteSnapshotSummary>(
          `/api/sites/${siteId}/snapshots/summary?recent_limit=48`
        );

        if (!isMounted) {
          return;
        }

        await Promise.allSettled(
          snapshotSummary.recent_gallery
            .slice(0, AUDIT_SNAPSHOT_PRELOAD_LIMIT)
            .map((snapshot) =>
              preloadSnapshotPreview(
                snapshot.preview_url || `/api/snapshots/${snapshot.id}/content`
              )
            )
        );

        if (!isMounted) {
          return;
        }

        setAvailableSavedSnapshots(snapshotSummary.recent_gallery);
      } catch (error) {
        if (!isMounted) {
          return;
        }

        setAvailableSavedSnapshots([]);
        setAvailableSnapshotError(
          error instanceof Error ? error.message : "Unable to load saved camera snapshots."
        );
      } finally {
        if (isMounted) {
          setIsLoadingAvailableSnapshots(false);
        }
      }
    };

    void loadAvailableSavedSnapshots();

    return () => {
      isMounted = false;
    };
  }, [hasAuditContext, siteId]);

  useEffect(() => {
    if (!fullReport || !reportReviewSectionRef.current) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      reportReviewSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [fullReport]);

  const refreshReportSelections = async () => {
    if (!hasAuditContext) {
      return;
    }

    const snapshots = await fetchClientApi<SelectedReportSnapshot[]>(
      `/api/reports/${reportId}/snapshots`
    );
    setReportSnapshots(snapshots);
  };

  const handleToggleSnapshotSelection = async (snapshot: CameraSnapshotPreview) => {
    if (!hasAuditContext) {
      setContextError("Open this workspace from Inspect before selecting report evidence.");
      return;
    }

    const nextSnapshotIds = selectedReportSnapshotIdSet.has(snapshot.id)
      ? reportSnapshots
          .map((reportSnapshot) => reportSnapshot.id)
          .filter((snapshotId) => snapshotId !== snapshot.id)
      : [...reportSnapshots.map((reportSnapshot) => reportSnapshot.id), snapshot.id];

    setSavingSnapshotId(snapshot.id);
    setReportSnapshotError("");

    try {
      await fetchClientApi(`/api/reports/${reportId}/snapshots/select`, {
        method: "POST",
        body: JSON.stringify({ snapshot_ids: nextSnapshotIds }),
      });

      await refreshReportSelections();
    } catch (error) {
      setReportSnapshotError(
        error instanceof Error ? error.message : "Unable to update selected report snapshots."
      );
    } finally {
      setSavingSnapshotId("");
    }
  };

  // The Heavy Lifter: Packages the photos, sends them to the Python AI engine, and maps the returned JSON right back into the screen's checklist
  const runAuditWithFiles = async (
    filesToAnalyze: File[],
    previewImagesOverride?: string[],
  ) => {
    if (!hasAuditContext) {
      setContextError("Open this workspace from Inspect before uploading photos for AI analysis.");
      return;
    }

    if (filesToAnalyze.length === 0) {
      return;
    }

    const formData = new FormData();
    for (const file of filesToAnalyze) {
      formData.append("files", file);
    }

    const nextPreviewImages =
      previewImagesOverride ??
      (await Promise.all(filesToAnalyze.map((file) => blobToDataUrl(file))));
    setSelectedImages(nextPreviewImages.filter(Boolean));
    setAnalysisFeedback("");

    formData.append("report_id", reportId);
    formData.append("site_id", siteId);

    // Send all of the photos to the backend
    try {
      const response = await fetch(`/api/audit-image`, {
        method: "POST", 
        body: formData,
        credentials: "same-origin",
      });
      const responseText = await response.text();
      let data: AuditResponsePayload;

      try {
        data = JSON.parse(responseText) as AuditResponsePayload;
      } catch {
        throw new Error(
          responseText.trim() || "AI analysis returned an unexpected response."
        );
      }

      if (!response.ok || data.status === "error") {
        throw new Error(
          data.error ||
            data.detail ||
            "AI analysis failed for the selected images."
        );
      }

      // KEEP EVERYTHING BELOW THIS EXACTLY THE SAME
      // Merges the AI data with the SWPPP questions
      const analysis = data.analysis;
      if (!analysis || !Array.isArray(analysis.audit_results)) {
        throw new Error("AI analysis returned no usable inspection results.");
      }

      const mergedResults = analysis.audit_results.map((item: AuditResultItem) => ({
        ...item,
        question: SWPPP_QUESTIONS[item.id - 1] || `SWPPP Requirement #${item.id}`
      }));
      setFullReport({ ...analysis, audit_results: mergedResults });

      // Update the textbox with the AI's summary
      setMetaForm(prev => ({
        ...prev,
        weather: analysis.visual_weather || prev.weather,
        corrections_description: analysis.summary_correction ? formatToBullets(analysis.summary_correction) : prev.corrections_description,
      }));
      setAnalysisFeedback(
        "AI analysis complete. Review the generated inspection report below, acknowledge certification, and generate the PDF to finalize the report."
      );
    } catch (error) {
      console.error("Connection failed:", error);
      const message =
        error instanceof Error ? error.message : "Unable to analyze the selected images.";
      setAnalysisFeedback(message);
      setReportSnapshotError(message);
    }
  };


// Catches the fallback photos when a user clicks the upload button and immediately triggers the AI analysis
// 1. Updated Selection Logic: Only stages the photos and shows previews
  const startAudit = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    // Save the files to our new 'stagedFiles' memory
    setStagedFiles(files);
    
    // Generate previews so we can see them in the box
    const previewUrls = await Promise.all(files.map((file) => blobToDataUrl(file)));
    setSelectedImages(previewUrls.filter(Boolean));
    
    setAnalysisFeedback(""); 
    e.target.value = ""; 
  };

  // 2. New Action Logic: This is what we will link to the button in Step 3
  const handleAnalyzeUploadedPhotos = async () => {
    if (stagedFiles.length === 0) return;
    
    // Now we finally call the AI using the files we saved above
    await runAuditWithFiles(stagedFiles, selectedImages);
    
    // Clear the stage so we don't accidentally run the same photos twice
    setStagedFiles([]);
  };

  // Removes a specific staged photo if the user clicks the "X"
  const handleRemoveImage = (indexToRemove: number) => {
    setStagedFiles((prevFiles) => prevFiles.filter((_, index) => index !== indexToRemove));
    setSelectedImages((prevImages) => prevImages.filter((_, index) => index !== indexToRemove));
  };

  const runAuditWithSelectedSnapshots = async () => {
    if (!hasAuditContext) {
      setContextError("Open this workspace from Inspect before analyzing report-selected snapshots.");
      return;
    }

    if (reportSnapshots.length === 0) {
      setReportSnapshotError("No report-selected snapshots are attached to this draft report yet.");
      return;
    }

    setIsRunningSelectedSnapshotAudit(true);
    setReportSnapshotError("");

    try {
      const selectedSnapshotFiles = await Promise.all(
        reportSnapshots.map(async (snapshot, index) => {
          const response = await fetch(`/api/snapshots/${snapshot.id}/content`, {
            credentials: "same-origin",
          });

          if (!response.ok) {
            throw new Error(`Unable to load selected snapshot ${snapshot.id}.`);
          }

          const blob = await response.blob();
          const fileType = blob.type || snapshot.mime_type || "image/jpeg";
          const fileExtension = fileType.includes("png") ? "png" : "jpg";
          const fileName = `${snapshot.camera_name || "camera-snapshot"}-${index + 1}.${fileExtension}`;

          return {
            file: new File([blob], fileName, { type: fileType }),
            previewImage: await blobToDataUrl(blob),
          };
        })
      );

      await runAuditWithFiles(
        selectedSnapshotFiles.map((entry) => entry.file),
        selectedSnapshotFiles.map((entry) => entry.previewImage)
      );
    } catch (error) {
      setReportSnapshotError(
        error instanceof Error ? error.message : "Unable to analyze selected report snapshots."
      );
    } finally {
      setIsRunningSelectedSnapshotAudit(false);
    }
  };

  // Looks for changes in every textbox
  const handleMetaChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setMetaForm({ ...metaForm, [e.target.name]: e.target.value });
  };

  // Implaments the AI results 
  const handleStatusChange = (index: number, newStatus: string) => {
    if (!fullReport) {
      return;
    }

    const updatedResults = [...fullReport.audit_results];
    updatedResults[index].status = newStatus;
    setFullReport({ ...fullReport, audit_results: updatedResults });
  };

  // Bundles up all manual edits, text box inputs, and AI results, then fires them off to Python to get permanently baked into a legal PDF
  const generatePDF = async () => {
    if (!hasAuditContext) {
      setContextError("Open this workspace from Inspect before generating a report artifact.");
      return;
    }

    if (!fullReport) {
      return;
    }

    const finalPayload = {
      metadata: {
        report_name: linkedReport?.name || metaForm.project_name,
        project_name: metaForm.project_name,
        date: metaForm.date,
        time: metaForm.time,
        weather: metaForm.weather,
        address: metaForm.address,
        owner: metaForm.owner,
        contractor: metaForm.contractor,
        site_contact: metaForm.site_contact,
        site_contact_number: metaForm.site_contact_number,
        other_contact: metaForm.other_contact,
        other_contact_number: metaForm.other_contact_number,
        updes_permit_no: metaForm.updes_permit_no,
        expiration_date: metaForm.expiration_date,
        jurisdiction: metaForm.jurisdiction,
        inspector: metaForm.inspector_name,
        inspector_title: metaForm.inspector_title,
        signature_date: metaForm.signature_date,
        photo_data: selectedImages
      },
      inspection_report: fullReport.audit_results,
      corrections: metaForm.corrections_description ? { "item_1": metaForm.corrections_description } : {}
    };

    setIsGeneratingPdf(true);
    setPdfGenerationFeedback("");

    try {
      const response = await fetchClientApi<{ fileUrl: string; fileSize?: string | null }>(
        `/api/reports/${reportId}/artifact`,
        {
          method: "POST",
          body: JSON.stringify(finalPayload),
        }
      );

      const finalizedReport = await fetchClientApi<Report>(
        `/api/reports/${reportId}/review`,
        {
          method: "POST",
          body: JSON.stringify({
            action: "finalize",
            report_path: response.fileUrl,
            file_size: response.fileSize ?? null,
            metadata: {
              auditArtifactSavedAt: new Date().toISOString(),
            },
          }),
        }
      );

      let nextPublishedAt = finalizedReport.publishedAt;
      let nextIsPublished = finalizedReport.isPublished ?? false;
      const feedbackMessage = canPublishReports
        ? "PDF saved, report finalized, and public publication enabled. Opening stored artifact..."
        : "PDF saved and report finalized. Public publication still requires a user with publish permission.";

      if (canPublishReports) {
        const publishedReport = await fetchClientApi<Report>(
          `/api/reports/${reportId}/publish`,
          {
            method: "POST",
          }
        );

        nextPublishedAt = publishedReport.publishedAt;
        nextIsPublished = publishedReport.isPublished ?? true;
      }

      setLinkedReport((previous) => {
        if (!previous) {
          return previous;
        }

        return {
          ...previous,
          fileUrl: response.fileUrl,
          size: response.fileSize ?? previous.size,
          workflowStatus: "finalized",
          reviewedAt: finalizedReport.reviewedAt ?? previous.reviewedAt,
          reviewedByUserId: finalizedReport.reviewedByUserId ?? previous.reviewedByUserId,
          finalizedAt: finalizedReport.finalizedAt ?? previous.finalizedAt,
          publishedAt: nextPublishedAt ?? previous.publishedAt,
          isPublished: nextIsPublished,
        };
      });

      setPdfGenerationFeedback(feedbackMessage);
      window.open(response.fileUrl, "_blank", "noopener,noreferrer");
    } catch (error) {
      console.error("PDF Generation failed:", error);
      setPdfGenerationFeedback(
        error instanceof Error ? error.message : "PDF generation failed."
      );
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // The visual aspect of the page starts here

  // Helper for input styles to keep JSX clean
  const inputStyle = { width: "90%", padding: "8px", borderRadius: "4px", border: "1px solid #ccc" };
  const labelStyle = { fontWeight: "bold", display: "block", marginBottom: "5px", fontSize: "14px" };
 

  // Draw everything below this into one browser
  return (
        <div style={{ padding: "20px", fontFamily: "sans-serif", maxWidth: "1400px", margin: "0 auto", backgroundColor: "#ffffff", minHeight: "100vh" }}>
          {/* Styles converted to React objects with camelCase */}
          <table style={{ width: "100%", marginBottom: "0px", paddingBottom: "0px", borderCollapse: "collapse" }}>
            <tbody>
              <tr>
                {/* Company Logo */}
                <td style={{ width: "25%", verticalAlign: "middle", textAlign: "left", border: "none" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="company-logo" src="/images/jtswppp-20logo.avif" alt="JT SWPPP Logo" style={{ height: "90px", width: "auto" }} />
                </td>

                {/* Form Title */}
                <td style={{ width: "75%", verticalAlign: "middle", textAlign: "right", border: "none" }}>
                  <h1 style={{ fontSize: "20px", fontWeight: "bold", textTransform: "uppercase", color: "#1a202c", margin: "0" }}>
                    SWPPP Compliance Inspection Form
                  </h1>
                </td>
              </tr>
            </tbody>
          </table> 

      <div
        style={{
          marginTop: "20px",
          marginBottom: "20px",
          padding: "16px 20px",
          borderRadius: "8px",
          border: contextError ? "1px solid #fca5a5" : "1px solid #cbd5e1",
          backgroundColor: contextError ? "#fef2f2" : "#f8fafc",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <h3 style={{ margin: 0, color: "#162d38", fontSize: "18px" }}>Report Context</h3>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <Link
              href="/dashboard/inspect"
              style={auditBackLinkStyle}
            >
              <ArrowLeft size={16} />
              <span>Back to Inspect</span>
            </Link>
            {linkedSite ? (
              <Link
                href={`/dashboard/jobsites/${linkedSite.id}`}
                style={auditForwardLinkStyle}
              >
                <span>Open Jobsite</span>
                <ArrowRight size={16} />
              </Link>
            ) : null}
          </div>
        </div>
        {isContextLoading ? (
          <p style={{ margin: "8px 0 0", color: "#475569", fontSize: "14px" }}>
            Loading linked report and jobsite context...
          </p>
        ) : hasAuditContext ? (
          <div style={{ marginTop: "8px", display: "grid", gap: "6px" }}>
            <p style={{ margin: 0, color: "#334155", fontSize: "14px" }}>
              <strong>Report:</strong> {linkedReport?.name}
            </p>
            <p style={{ margin: 0, color: "#334155", fontSize: "14px" }}>
              <strong>Jobsite:</strong> {linkedSite?.name}
            </p>
            <p style={{ margin: 0, color: "#64748b", fontSize: "13px" }}>
              This audit workspace is tied to report <code>{reportId}</code> and jobsite <code>{siteId}</code>.
            </p>
          </div>
        ) : (
          <p style={{ margin: "8px 0 0", color: "#991b1b", fontSize: "14px" }}>
            {contextError}
          </p>
        )}
      </div>

      <div
        style={{
          marginBottom: "20px",
          padding: "16px 20px",
          borderRadius: "8px",
          border: "1px solid #cbd5e1",
          backgroundColor: "#f8fafc",
        }}
      >
        <div style={{ marginBottom: "18px" }}>
          <h3 style={{ margin: 0, color: "#162d38", fontSize: "18px" }}>Choose Saved Camera Snapshots</h3>
          <p style={{ margin: "8px 0 0", color: "#475569", fontSize: "14px" }}>
            Select the saved jobsite snapshots you want bound to this draft report before running AI analysis.
          </p>
        </div>

        {isLoadingAvailableSnapshots ? (
          <p style={{ margin: "0 0 16px", color: "#475569", fontSize: "14px" }}>
            Loading saved camera snapshots...
          </p>
        ) : availableSnapshotError ? (
          <p style={{ margin: "0 0 16px", color: "#991b1b", fontSize: "14px" }}>
            {availableSnapshotError}
          </p>
        ) : availableSavedSnapshots.length === 0 ? (
          <p style={{ margin: "0 0 16px", color: "#475569", fontSize: "14px" }}>
            No saved camera snapshots are available for this jobsite yet. Capture and save snapshots on the jobsite page if you need evidence before AI analysis.
          </p>
        ) : (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", marginBottom: "20px" }}>
            {availableSavedSnapshots.map((snapshot, index) => {
              const isSelected = selectedReportSnapshotIdSet.has(snapshot.id);
              const isSavingThisSnapshot = savingSnapshotId === snapshot.id;

              return (
                <div
                  key={snapshot.id}
                  style={{
                    width: "220px",
                    overflow: "hidden",
                    borderRadius: "8px",
                    border: isSelected ? "1px solid #4f46e5" : "1px solid #dbe2ea",
                    backgroundColor: "#ffffff",
                    boxShadow: isSelected ? "0 0 0 1px rgba(79,70,229,0.15)" : "none",
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={snapshot.preview_url || `/api/snapshots/${snapshot.id}/content`}
                    alt={snapshot.camera_name || "Saved camera snapshot"}
                    loading={index < AUDIT_SNAPSHOT_PRELOAD_LIMIT ? "eager" : "lazy"}
                    fetchPriority={index < 6 ? "high" : "auto"}
                    decoding="async"
                    style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover" }}
                  />
                  <div style={{ padding: "10px 12px" }}>
                    <p style={{ margin: 0, color: "#162d38", fontSize: "14px", fontWeight: 600 }}>
                      {snapshot.camera_name || "Camera snapshot"}
                    </p>
                    <p style={{ margin: "6px 0 0", color: "#64748b", fontSize: "12px" }}>
                      {new Date(snapshot.captured_at).toLocaleString()}
                    </p>
                    <button
                      onClick={() => void handleToggleSnapshotSelection(snapshot)}
                      disabled={!hasAuditContext || Boolean(savingSnapshotId)}
                      style={{
                        width: "100%",
                        marginTop: "10px",
                        padding: "8px 10px",
                        borderRadius: "6px",
                        border: isSelected ? "1px solid #4f46e5" : "1px solid #cbd5e1",
                        backgroundColor: isSelected ? "#eef2ff" : "#f8fafc",
                        color: isSelected ? "#3730a3" : "#162d38",
                        fontWeight: 700,
                        cursor: !hasAuditContext || Boolean(savingSnapshotId) ? "not-allowed" : "pointer",
                        opacity: !hasAuditContext || Boolean(savingSnapshotId) ? 0.7 : 1,
                      }}
                    >
                      {isSavingThisSnapshot
                        ? "Saving..."
                        : isSelected
                          ? "Remove from report"
                          : "Use for report"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "12px" }}>
          <div>
            <h3 style={{ margin: 0, color: "#162d38", fontSize: "18px" }}>Selected Camera Evidence</h3>
            <p style={{ margin: "8px 0 0", color: "#475569", fontSize: "14px" }}>
              Report-selected snapshots are now the primary AI evidence source. Manual photo upload remains available as fallback.
            </p>
          </div>
          <button
            onClick={runAuditWithSelectedSnapshots}
            disabled={!hasAuditContext || isLoadingReportSnapshots || reportSnapshots.length === 0 || isRunningSelectedSnapshotAudit}
            style={{
              alignSelf: "flex-start",
              backgroundColor:
                !hasAuditContext || isLoadingReportSnapshots || reportSnapshots.length === 0 || isRunningSelectedSnapshotAudit
                  ? "#cbd5e1"
                  : "#162d38",
              color:
                !hasAuditContext || isLoadingReportSnapshots || reportSnapshots.length === 0 || isRunningSelectedSnapshotAudit
                  ? "#475569"
                  : "#ffffff",
              padding: "10px 14px",
              borderRadius: "6px",
              border: "none",
              cursor:
                !hasAuditContext || isLoadingReportSnapshots || reportSnapshots.length === 0 || isRunningSelectedSnapshotAudit
                  ? "not-allowed"
                  : "pointer",
              fontWeight: "bold",
            }}
          >
            {isRunningSelectedSnapshotAudit ? "Analyzing selected snapshots..." : "Analyze selected snapshots"}
          </button>
        </div>

        {analysisFeedback ? (
          <div
            style={{
              marginTop: "14px",
              padding: "12px 14px",
              borderRadius: "8px",
              border: "1px solid #86efac",
              backgroundColor: "#f0fdf4",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            }}
          >
            <p style={{ margin: 0, color: "#166534", fontSize: "14px", fontWeight: 600 }}>
              {analysisFeedback}
            </p>
            {fullReport ? (
              <button
                onClick={() =>
                  reportReviewSectionRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "start",
                  })
                }
                style={{
                  padding: "8px 12px",
                  borderRadius: "6px",
                  border: "1px solid #16a34a",
                  backgroundColor: "#ffffff",
                  color: "#166534",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Jump to report review
              </button>
            ) : null}
          </div>
        ) : null}

        {isLoadingReportSnapshots ? (
          <p style={{ margin: "12px 0 0", color: "#475569", fontSize: "14px" }}>
            Loading selected report snapshots...
          </p>
        ) : reportSnapshotError ? (
          <p style={{ margin: "12px 0 0", color: "#991b1b", fontSize: "14px" }}>
            {reportSnapshotError}
          </p>
        ) : reportSnapshots.length === 0 ? (
          <p style={{ margin: "12px 0 0", color: "#475569", fontSize: "14px" }}>
            No snapshots are attached to this draft report yet. Select one or more saved camera snapshots above before running AI analysis.
          </p>
        ) : (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", marginTop: "16px" }}>
            {reportSnapshots.map((snapshot, index) => (
              <div
                key={snapshot.id}
                style={{
                  width: "220px",
                  overflow: "hidden",
                  borderRadius: "8px",
                  border: "1px solid #dbe2ea",
                  backgroundColor: "#ffffff",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/snapshots/${snapshot.id}/content`}
                  alt={snapshot.camera_name || "Selected report snapshot"}
                  loading={index < AUDIT_SNAPSHOT_PRELOAD_LIMIT ? "eager" : "lazy"}
                  fetchPriority={index < 6 ? "high" : "auto"}
                  decoding="async"
                  style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover" }}
                />
                <div style={{ padding: "10px 12px" }}>
                  <p style={{ margin: 0, color: "#162d38", fontSize: "14px", fontWeight: 600 }}>
                    {snapshot.camera_name || "Camera snapshot"}
                  </p>
                  <p style={{ margin: "6px 0 0", color: "#64748b", fontSize: "12px" }}>
                    {new Date(snapshot.captured_at).toLocaleString()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* The Dropzone Box */}
        <div style={{ 
          marginBottom: "20px", 
          marginTop: "20px",
          padding: "20px", 
          backgroundColor: "#ffffff", 
          border: "2px dashed #94a3b8", 
          borderRadius: "8px", 
          boxShadow: "0 1px 3px rgba(0,0,0,0.1)"
        }}>
          
          {/* Turns wording in the dropzone box into one line */}
          <div style={{ 
            display: "flex", 
            alignItems: "center", 
            justifyContent: "center", 
            flexWrap: "wrap", 
            gap: "5px",
            marginBottom: selectedImages.length > 0 ? "5px" : "0"

          // File loader
          }}>
            <h3 style={{ margin: 0, color: "#162d38", fontSize: "18px", whiteSpace: "nowrap" }}>
              Upload Fallback Site Photos:
            </h3>
            <input 
              type="file" 
              id="file-upload" 
              multiple 
              onChange={startAudit} 
              disabled={!hasAuditContext || isContextLoading}
              style={{ display: "none" }} 
            />
            
            <label 
              htmlFor="file-upload" 
              // Tell React to listen for the mouse entering the button
              onMouseEnter={() => setIsUploadingHovered(true)}
              // Tell React to listen for the mouse leaving the button
              onMouseLeave={() => setIsUploadingHovered(false)}
              // Style for the choose files button
              style={{ 
                backgroundColor:
                  !hasAuditContext || isContextLoading
                    ? "#cbd5e1"
                    : isUploadingHovered
                      ? "#162d38"
                      : "#acd7f3",
                color: !hasAuditContext || isContextLoading ? "#475569" : "white", 
                padding: "8px 16px", 
                borderRadius: "6px", 
                cursor: !hasAuditContext || isContextLoading ? "not-allowed" : "pointer", 
                fontWeight: "bold",
                fontSize: "14px",
                marginLeft: "10px",
                boxShadow: "0 1px 2px rgba(0,0,0,0.1)",
                transition: "background-color 0.2s ease-in-out",
                opacity: !hasAuditContext || isContextLoading ? 0.85 : 1
              }}
            >
              {hasAuditContext ? "Choose fallback photos" : "Audit context required"}
            </label>
          </div>


          {/* Automatically display selected images and the new Analyze button */}
          {selectedImages.length > 0 && (
            <div style={{ 
              display: "flex", 
              flexDirection: "column", 
              alignItems: "center", 
              gap: "20px", 
              marginTop: "10px", 
              paddingTop: "20px", 
              borderTop: "1px solid #e2e8f0" 
            }}>
              {/* This is the Row of Photos */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", justifyContent: "center" }}>
  {selectedImages.map((imgSrc, index) => (
    /* NEW: Wrapped each image and button in a relative container.
      This ensures the black 'x' stays pinned inside this specific box. 
    */
    <div key={index} style={{ position: "relative", height: "300px", width: "300px" }}>
      
      {/* The original image code, slightly updated to fit the new container */}
      <img 
        src={imgSrc} 
        alt={`Site Photo ${index + 1}`} 
        style={{ 
          height: "100%", 
          width: "100%",
          objectFit: "cover", 
          borderRadius: "6px",
          border: "1px solid #cbd5e1",
          boxShadow: "0 2px 4px rgba(0,0,0,0.1)"
        }} 
      />

      {/* NEW: The Close Button.
        This provides the black 'x' with a little white circle background for contrast,
        positioned neatly in the top-right corner of the image.
      */}
      <button
        onClick={() => {
          // You will need to define a handleRemoveImage function in your component
          if (typeof handleRemoveImage === 'function') {
            handleRemoveImage(index);
          } else {
            console.warn("Please define handleRemoveImage(index) to remove this image.");
          }
        }}
        style={{
          position: "absolute",
          top: "10px",
          right: "10px",
          
          /* Visual: Black 'x' on a little white circle background */
          backgroundColor: "#ffffff", // white background
          color: "#000000",           // black text ('x')
          
          /* Shape and Size */
          border: "1px solid #cbd5e1",
          borderRadius: "50%",        // forces a perfect circle
          width: "30px",
          height: "30px",
          
          /* Alignment and Typography */
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: "bold",
          fontSize: "16px",
          
          /* Final Touches */
          cursor: "pointer",
          boxShadow: "0 2px 4px rgba(0,0,0,0.2)",
          padding: "0" // ensures the 'x' is perfectly centered
        }}
        title="Remove image"
              >
                ✕
              </button>
            </div>
          ))}
        </div>

              {/* CRITICAL: The New Analyze Button must be inside this div */}
              <button
                type="button"
                onClick={handleAnalyzeUploadedPhotos}
                // 1. Tell React to listen for the mouse touching the button
                onMouseEnter={() => setIsAnalyzeHovered(true)}
                onMouseLeave={() => setIsAnalyzeHovered(false)}
                disabled={!hasAuditContext || stagedFiles.length === 0 || isRunningSelectedSnapshotAudit}
                style={{
                  backgroundColor: !hasAuditContext || stagedFiles.length === 0 || isRunningSelectedSnapshotAudit 
                    ? "#cbd5e1"        
                    : isAnalyzeHovered 
                      ? "#162d38"      
                      : "#acd7f3",     
                  color: !hasAuditContext || stagedFiles.length === 0 || isRunningSelectedSnapshotAudit 
                    ? "#475569" 
                    : "white",
                  padding: "8px 16px", 
                  borderRadius: "6px",
                  border: "none",
                  cursor: !hasAuditContext || stagedFiles.length === 0 || isRunningSelectedSnapshotAudit 
                    ? "not-allowed" 
                    : "pointer",
                  fontWeight: "bold",
                  fontSize: "14px",
                  boxShadow: "0 1px 2px rgba(0,0,0,0.1)",
                  transition: "background-color 0.2s ease-in-out", 
                  zIndex: 10 
                }}
              >
                {isRunningSelectedSnapshotAudit ? "Analyzing uploaded photos..." : "Analyze uploaded photos"}
              </button>
            </div>
          )}

        </div>
      

      {fullReport && (
        <div ref={reportReviewSectionRef} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          
          <div style={{ padding: "20px", backgroundColor: "#e0f2fe", borderRadius: "8px" }}>
            <h3 style={{ marginTop: 0, color: "#162d38", fontWeight: "300", marginBottom: "5px"}}>Report Details</h3>
            
            {/* Change the UI grid to hold all the meta data text boxes */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
              
              <div>
                <label style={labelStyle}>Project Name</label>
                <input name="project_name" value={metaForm.project_name} onChange={handleMetaChange} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Permit #</label>
                <input name="updes_permit_no" value={metaForm.updes_permit_no} onChange={handleMetaChange} style={inputStyle} />
              </div>

              <div>
                <label style={labelStyle}>Date</label>
                <input name="date" value={metaForm.date} onChange={handleMetaChange} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Time</label>
                <input name="time" value={metaForm.time} onChange={handleMetaChange} style={inputStyle} />
              </div>

              <div>
                <label style={labelStyle}>Weather Conditions</label>
                <input name="weather" value={metaForm.weather} onChange={handleMetaChange} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Address</label>
                <input name="address" value={metaForm.address} onChange={handleMetaChange} style={inputStyle} />
              </div>

              <div>
                <label style={labelStyle}>Owner</label>
                <input name="owner" value={metaForm.owner} onChange={handleMetaChange} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Contractor</label>
                <input name="contractor" value={metaForm.contractor} onChange={handleMetaChange} style={inputStyle} />
              </div>

              <div>
                <label style={labelStyle}>Site Contact</label>
                <input name="site_contact" value={metaForm.site_contact} onChange={handleMetaChange} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Site Contact Number</label>
                <input name="site_contact_number" value={metaForm.site_contact_number} onChange={handleMetaChange} style={inputStyle} />
              </div>

              <div>
                <label style={labelStyle}>Other Contact</label>
                <input name="other_contact" value={metaForm.other_contact} onChange={handleMetaChange} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Other Contact Number</label>
                <input name="other_contact_number" value={metaForm.other_contact_number} onChange={handleMetaChange} style={inputStyle} />
              </div>

              <div>
                <label style={labelStyle}>Expiration Date</label>
                <input name="expiration_date" value={metaForm.expiration_date} onChange={handleMetaChange} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Local Jurisdiction</label>
                <input name="jurisdiction" value={metaForm.jurisdiction} onChange={handleMetaChange} style={inputStyle} />
              </div>
            </div>
          </div>
          
          {/* Wrap the questions in a 3-column grid container */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(1, 1fr)", gap: "5px" }}>
            {fullReport.audit_results.map((item: AuditResultItem, index: number) => (
              <AuditCard key={index} item={item} index={index} onUpdate={handleStatusChange} />
            ))}
          </div>
          
          <div style={{ padding: "20px", backgroundColor: "#e0f2fe", borderRadius: "8px" }}>
          <h3 style={{ marginTop: 0, color: "#162d38", fontWeight: "300", marginBottom: "5px"}}>Corrections & Certification</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div>
                <label style={labelStyle}>Corrective Items</label>
                                      <textarea 
                        name="corrections_description" 
                        value={metaForm.corrections_description} 
                        onChange={handleMetaChange} 
                        onKeyDown={(e) => {
                          // When the user presses Enter, stop the normal line break, and inject a new line + a bullet point!
                          if (e.key === 'Enter') {
                            e.preventDefault(); 
                            setMetaForm({ 
                              ...metaForm, 
                              corrections_description: metaForm.corrections_description + '\n• ' 
                            });
                          }
                        }}
                        style={{ 
                          ...inputStyle, 
                          minHeight: "100px", 
                          resize: "vertical", 
                          fontFamily: "inherit",
                          lineHeight: "1.5"
                        }} 
                      />
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3">
                <div>
                   <label style={labelStyle}>Inspector Name</label>
                   <input name="inspector_name" value={metaForm.inspector_name} onChange={handleMetaChange} style={inputStyle} />
                </div>
                <div>
                   <label style={labelStyle}>Title</label>
                   <input name="inspector_title" value={metaForm.inspector_title} onChange={handleMetaChange} style={inputStyle} />
                </div>
                <div>
                   <label style={labelStyle}>Signature Date</label>
                   <input name="signature_date" value={metaForm.signature_date} onChange={handleMetaChange} style={inputStyle} />
                </div>
              </div>
            </div>
            </div>

            <div style={{ display: "flex", gap: "15px", alignItems: "center", border: "1px solid #e4e3e3", padding: "15px", borderRadius: "8px", backgroundColor: "#ffffff", marginBottom: "3px" }}>
            {/* The Red X / Green Check Toggle */}
            <button
              onClick={() => setIsCertified(!isCertified)}
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "50%",
                border: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                flexShrink: 0,
                backgroundColor: isCertified ? "#1f932c" : "#ef4444", // Green if true, Red if false
                color: "white",
                fontWeight: "bold",
                fontSize: "20px",
                transition: "background-color 0.2s"
              }}
            >
              {isCertified ? "✓" : "✗"}
            </button>

            {/* The Certification Text */}
            <p style={{ margin: "0", fontSize: "13px", color: "#374151", lineHeight: "1.5" }}>
              <strong>Certification:</strong> I certify under penalty of law that this document and all attachments were prepared under my direction or supervision in accordance with a system designed to assure that qualified personnel properly gathered and evaluated the information submitted. Based on my inquiry of the person or persons who manage the system, or those persons directly responsible for gathering the information, the information submitted is, to the best of my knowledge and belief, true, accurate, and complete. I am aware that there are significant penalties for submitting false information, including the possibility of fine and imprisonment for knowing violations.</p>
          </div>

                {/* Generate PDF Button */}
          <button 
            onClick={generatePDF} 
            disabled={!isCertified || !hasAuditContext || isGeneratingPdf}
            style={{  
              padding: "15px", 
              fontSize: "18px",
              fontWeight: "bold",
              border: "none",
              borderRadius: "8px",
              width: "100%",
              backgroundColor: isCertified && hasAuditContext && !isGeneratingPdf ? "#162d38" : "#e0f2fe", // Bright blue if locked, dark blue if unlocked
              color: isCertified && hasAuditContext && !isGeneratingPdf ? "#ffffff" : "#000000", // white if unlocked, black if locked
              cursor: isCertified && hasAuditContext && !isGeneratingPdf ? "pointer" : "not-allowed",
              opacity: isCertified && hasAuditContext && !isGeneratingPdf ? 1 : 0.8
                }}
                >
                    {isGeneratingPdf
                      ? "Generating and Saving PDF Report..."
                      : isCertified && hasAuditContext
                        ? "Generate PDF Report"
                        : "Acknowledge certification and linked audit context to Generate PDF Report"}
                </button>
          {pdfGenerationFeedback && (
            <p style={{ marginTop: "10px", fontSize: "14px", color: pdfGenerationFeedback.toLowerCase().includes("failed") ? "#991b1b" : "#334155" }}>
              {pdfGenerationFeedback}
            </p>
          )}

                <div
                    style={{
                      marginTop: "20px",
                      display: "flex",
                      gap: "12px",
                      flexWrap: "wrap",
                      justifyContent: "flex-end",
                    }}
                >
                    <Link href="/dashboard/inspect" style={auditBackLinkStyle}>
                        <ArrowLeft size={16} />
                        <span>Back to Inspect</span>
                    </Link>
                    <Link 
                        href={linkedSite ? `/dashboard/jobsites/${linkedSite.id}` : "/dashboard/inspect"} 
                        style={linkedSite ? auditForwardLinkStyle : auditBackLinkStyle}
                    >
                        {linkedSite ? (
                          <>
                            <span>Open Jobsite</span>
                            <ArrowRight size={16} />
                          </>
                        ) : (
                          <>
                            <ArrowLeft size={16} />
                            <span>Back to Dashboard</span>
                          </>
                        )}
                    </Link>
                </div>

            </div>
        )}
        </div>
    );
}

// Wraps the entire page in a React Suspense boundary so Next.js doesn't crash while waiting to read the URL parameters
export default function AuditPage() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            padding: "20px",
            fontFamily: "sans-serif",
            maxWidth: "1400px",
            margin: "0 auto",
            backgroundColor: "#ffffff",
            minHeight: "100vh",
          }}
        >
          <p style={{ color: "#475569", fontSize: "14px" }}>Loading audit workspace...</p>
        </div>
      }
    >
      <AuditPageContent />
    </Suspense>
  );
}
