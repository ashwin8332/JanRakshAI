"use client"

import { useState, useEffect } from "react"
import { 
  Plus, 
  Upload, 
  Search, 
  Filter, 
  MoreHorizontal, 
  Eye, 
  Pencil, 
  MapPin,
  Download,
  Loader2,
  ExternalLink,
  Calendar,
  FileText,
  RefreshCw,
  UserPlus
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { firsAPI, zonesAPI, officersAPI, errorMessage } from "@/lib/api"
import { toast } from "sonner"
import { Textarea } from "@/components/ui/textarea"

// Types
interface FIR {
  id: string
  firNumber: string
  status: string
  incidentType: string
  incidentDate: string
  incidentTime?: string
  location: string
  latitude?: number
  longitude?: number
  description: string
  complainantName: string
  complainantPhone?: string
  complainantEmail?: string
  accusedName?: string
  registeredById: string
  registeredBy?: { name?: string; email: string }
  assignedToId?: string
  assignedTo?: { name?: string; email: string }
  zoneId?: string
  zone?: { name: string }
  evidence?: { name: string; image: string }[] | null
  investigationNotes?: string | null
  closureReason?: string | null
  createdAt: string
}

const FIR_STATUSES = ["FILED", "UNDER_INVESTIGATION", "TRANSFERRED", "CLOSED"] as const
const CSV_COLUMNS = ["incidentType", "incidentDate", "incidentTime", "location", "description", "complainantName", "complainantPhone", "complainantEmail", "accusedName"]
const MAX_IMPORT_ROWS = 200

/** Minimal RFC 4180 CSV parser (quoted fields, escaped quotes, CRLF line endings). */
function parseCSV(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ""
  let quoted = false
  const src = text.replace(/^\uFEFF/, "")
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ",") { row.push(field); field = "" }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++
      row.push(field); field = ""
      if (row.some((v) => v.trim() !== "")) rows.push(row)
      row = []
    } else field += c
  }
  row.push(field)
  if (row.some((v) => v.trim() !== "")) rows.push(row)
  return rows
}

interface Zone {
  id: string
  name: string
}

interface Officer {
  id: string
  name?: string
  email: string
}

const crimeTypes = ["All Types", "Theft", "Assault", "Robbery", "Vandalism", "Burglary", "Vehicle Theft", "Fraud", "Murder", "Kidnapping"]
const statuses = ["All Status", "DRAFT", "FILED", "UNDER_INVESTIGATION", "CLOSED", "TRANSFERRED"]

export default function FIRManagement() {
  const [firs, setFirs] = useState<FIR[]>([])
  const [zones, setZones] = useState<Zone[]>([])
  const [officers, setOfficers] = useState<Officer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [searchTerm, setSearchTerm] = useState("")
  const [selectedCrimeType, setSelectedCrimeType] = useState("All Types")
  const [selectedStatus, setSelectedStatus] = useState("All Status")
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false)
  const [firDialog, setFirDialog] = useState<{ fir: FIR; mode: "details" | "assign" | "status" } | null>(null)
  const [dialogOfficer, setDialogOfficer] = useState("")
  const [dialogStatus, setDialogStatus] = useState("FILED")
  const [dialogNotes, setDialogNotes] = useState("")
  const [dialogReason, setDialogReason] = useState("")
  const [dialogBusy, setDialogBusy] = useState(false)
  const [csvFile, setCsvFile] = useState<File | null>(null)
  const [importing, setImporting] = useState(false)
  const [importProgress, setImportProgress] = useState(0)
  const [importResult, setImportResult] = useState<{ ok: number; failed: { row: number; error: string }[]; truncated: boolean } | null>(null)

  // Form state
  const [formData, setFormData] = useState({
    incidentType: "",
    incidentDate: "",
    incidentTime: "",
    location: "",
    description: "",
    complainantName: "",
    complainantPhone: "",
    complainantEmail: "",
    accusedName: "",
    zoneId: "",
  })

  const officerName = (id?: string | null) => {
    const o = officers.find((x) => x.id === id)
    return o ? o.name || o.email : null
  }

  const openFir = (fir: FIR, mode: "details" | "assign" | "status") => {
    setDialogOfficer(fir.assignedToId ?? "")
    setDialogStatus(fir.status === "DRAFT" ? "FILED" : fir.status)
    setDialogNotes(fir.investigationNotes ?? "")
    setDialogReason(fir.closureReason ?? "")
    setFirDialog({ fir, mode })
  }

  const saveFirDialog = async () => {
    if (!firDialog) return
    setDialogBusy(true)
    try {
      if (firDialog.mode === "assign") {
        if (!dialogOfficer) throw new Error("Choose an officer.")
        await firsAPI.assign(firDialog.fir.id, dialogOfficer)
        toast.success(`${firDialog.fir.firNumber} assigned to ${officerName(dialogOfficer) ?? "officer"}`)
      } else {
        if (dialogStatus === "CLOSED" && !dialogReason.trim()) throw new Error("Give a reason for closing this FIR.")
        await firsAPI.update(firDialog.fir.id, {
          status: dialogStatus,
          investigationNotes: dialogNotes.trim() || undefined,
          closureReason: dialogStatus === "CLOSED" ? dialogReason.trim() : undefined,
        })
        toast.success(`${firDialog.fir.firNumber} updated`)
      }
      setFirDialog(null)
      fetchData()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setDialogBusy(false)
    }
  }

  const downloadTemplate = () => {
    const lines = [
      CSV_COLUMNS.join(","),
      'Theft,2026-11-01,18:30,"Station Road, Borivali West",Mobile phone snatched near the bus stop,Ravi Kumar,+91 98765 43210,ravi@example.com,',
    ]
    const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" }))
    const a = document.createElement("a")
    a.href = url
    a.download = "fir-import-template.csv"
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }

  const resetImport = () => {
    setCsvFile(null)
    setImportResult(null)
    setImportProgress(0)
  }

  const importCSV = async () => {
    if (!csvFile) return
    if (csvFile.size > 1_000_000) {
      toast.error("The file is larger than 1 MB. Split it into smaller files.")
      return
    }
    let rows: string[][]
    try {
      rows = parseCSV(await csvFile.text())
    } catch {
      toast.error("Could not read this file.")
      return
    }
    if (rows.length < 2) {
      toast.error("The file has no data rows.")
      return
    }
    const header = rows[0].map((h) => h.trim())
    const missing = ["incidentType", "incidentDate", "location", "complainantName"].filter((c) => !header.includes(c))
    if (missing.length) {
      toast.error(`Missing column(s): ${missing.join(", ")}. Download the template for the expected format.`)
      return
    }
    const data = rows.slice(1, MAX_IMPORT_ROWS + 1)
    setImporting(true)
    setImportProgress(0)
    const failed: { row: number; error: string }[] = []
    let ok = 0
    for (let i = 0; i < data.length; i++) {
      const rec: Record<string, string> = {}
      header.forEach((h, j) => { rec[h] = (data[i][j] ?? "").trim() })
      try {
        await firsAPI.create({
          incidentType: rec.incidentType,
          incidentDate: rec.incidentDate,
          incidentTime: rec.incidentTime || undefined,
          location: rec.location,
          description: rec.description || undefined,
          complainantName: rec.complainantName,
          complainantPhone: rec.complainantPhone || undefined,
          complainantEmail: rec.complainantEmail || undefined,
          accusedName: rec.accusedName || undefined,
        })
        ok++
      } catch (err) {
        failed.push({ row: i + 2, error: errorMessage(err) })
      }
      setImportProgress(i + 1)
    }
    setImporting(false)
    setImportResult({ ok, failed, truncated: rows.length - 1 > MAX_IMPORT_ROWS })
    if (ok) {
      toast.success(`Imported ${ok} FIR${ok === 1 ? "" : "s"}`)
      fetchData()
    }
  }

  const fetchData = async () => {
    try {
      setLoading(true)
      setError(null)
      const [firsData, zonesData, officersData] = await Promise.all([
        firsAPI.getAll(),
        zonesAPI.getAll(),
        officersAPI.getAll()
      ])
      setFirs(Array.isArray(firsData) ? firsData : [])
      setZones(Array.isArray(zonesData) ? zonesData : [])
      setOfficers(Array.isArray(officersData) ? officersData : [])
    } catch (err) {
      toast.error(errorMessage(err, "Could not load FIRs."))
      setError("Failed to load data")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  const handleCreateFIR = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await firsAPI.create({
        incidentType: formData.incidentType,
        incidentDate: formData.incidentDate,
        incidentTime: formData.incidentTime || undefined,
        location: formData.location,
        description: formData.description,
        complainantName: formData.complainantName,
        complainantPhone: formData.complainantPhone || undefined,
        complainantEmail: formData.complainantEmail || undefined,
        accusedName: formData.accusedName || undefined,
        zoneId: formData.zoneId || undefined,
      })
      setIsAddDialogOpen(false)
      setFormData({
        incidentType: "",
        incidentDate: "",
        incidentTime: "",
        location: "",
        description: "",
        complainantName: "",
        complainantPhone: "",
        complainantEmail: "",
        accusedName: "",
        zoneId: "",
      })
      toast.success("FIR registered")
      fetchData()
    } catch (err) {
      toast.error(errorMessage(err, "Could not register the FIR."))
    }
  }

  const filteredFirs = firs.filter(fir => {
    const matchesSearch = fir.firNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         fir.location.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         fir.complainantName.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesCrimeType = selectedCrimeType === "All Types" || fir.incidentType === selectedCrimeType
    const matchesStatus = selectedStatus === "All Status" || fir.status === selectedStatus
    return matchesSearch && matchesCrimeType && matchesStatus
  })

  const getStatusDisplay = (status: string) => {
    switch (status) {
      case "DRAFT": return "Draft"
      case "FILED": return "Filed"
      case "UNDER_INVESTIGATION": return "Under Investigation"
      case "CLOSED": return "Closed"
      case "TRANSFERRED": return "Transferred"
      default: return status
    }
  }

  const stats = {
    total: firs.length,
    filed: firs.filter(f => f.status === "FILED").length,
    investigating: firs.filter(f => f.status === "UNDER_INVESTIGATION").length,
    closed: firs.filter(f => f.status === "CLOSED").length,
  }

  if (loading) {
    return (
      <div className="p-4 lg:p-6 flex items-center justify-center min-h-[400px]">
        <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="p-4 lg:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">FIR Management</h1>
          <p className="text-muted-foreground">Manage and track First Information Reports</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="gap-2 bg-transparent" onClick={fetchData}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Dialog open={isUploadDialogOpen} onOpenChange={(o) => { if (importing) return; setIsUploadDialogOpen(o); if (!o) resetImport() }}>
            <DialogTrigger asChild>
              <Button variant="outline" className="gap-2 bg-transparent">
                <Upload className="h-4 w-4" />
                Upload CSV
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Upload FIR Data</DialogTitle>
                <DialogDescription>
                  Upload a CSV file containing FIR records
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-2">
                {importResult ? (
                  <div className="space-y-3 text-sm" role="status">
                    <p className="font-medium">
                      Imported {importResult.ok} of {importResult.ok + importResult.failed.length} row{importResult.ok + importResult.failed.length === 1 ? "" : "s"}.
                    </p>
                    {importResult.truncated && (
                      <p className="text-muted-foreground">Only the first {MAX_IMPORT_ROWS} rows were processed.</p>
                    )}
                    {importResult.failed.length > 0 && (
                      <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
                        {importResult.failed.map((f) => <li key={f.row}>Row {f.row}: {f.error}</li>)}
                      </ul>
                    )}
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" onClick={resetImport}>Import another file</Button>
                      <Button onClick={() => { setIsUploadDialogOpen(false); resetImport() }}>Done</Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <label
                      htmlFor="fir-csv"
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault()
                        const f = e.dataTransfer.files?.[0]
                        if (f) setCsvFile(f)
                      }}
                      className="block cursor-pointer rounded-lg border-2 border-dashed border-border p-8 text-center transition-colors hover:border-primary/60 hover:bg-primary/5 focus-within:border-primary"
                    >
                      <Upload className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
                      <p className="text-sm font-medium">{csvFile ? csvFile.name : "Drop a CSV file here, or click to choose"}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {csvFile ? `${(csvFile.size / 1024).toFixed(1)} KB` : `Up to ${MAX_IMPORT_ROWS} rows, 1 MB maximum`}
                      </p>
                      <input
                        id="fir-csv"
                        type="file"
                        accept=".csv,text/csv"
                        className="sr-only"
                        onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
                      />
                    </label>
                    <p className="text-xs text-muted-foreground">
                      Required columns: incidentType, incidentDate (YYYY-MM-DD), location, complainantName.{" "}
                      <button type="button" onClick={downloadTemplate} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                        <Download className="h-3 w-3" /> Download template
                      </button>
                    </p>
                    {importing && (
                      <p className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" /> Importing row {importProgress}...
                      </p>
                    )}
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" disabled={importing} onClick={() => { setIsUploadDialogOpen(false); resetImport() }}>
                        Cancel
                      </Button>
                      <Button onClick={importCSV} disabled={!csvFile || importing}>
                        {importing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Import
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </DialogContent>
          </Dialog>

          <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="h-4 w-4" />
                Add FIR
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Add New FIR</DialogTitle>
                <DialogDescription>
                  Create a new First Information Report
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateFIR} className="space-y-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="crimeType">Crime Type</Label>
                    <Select 
                      value={formData.incidentType}
                      onValueChange={(value) => setFormData(prev => ({ ...prev, incidentType: value }))}
                    >
                      <SelectTrigger id="crimeType">
                        <SelectValue placeholder="Select type" />
                      </SelectTrigger>
                      <SelectContent>
                        {crimeTypes.slice(1).map(type => (
                          <SelectItem key={type} value={type}>{type}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="date">Date</Label>
                    <Input 
                      id="date" 
                      type="date" 
                      value={formData.incidentDate}
                      onChange={(e) => setFormData(prev => ({ ...prev, incidentDate: e.target.value }))}
                      required
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="time">Time</Label>
                    <Input 
                      id="time" 
                      type="time" 
                      value={formData.incidentTime}
                      onChange={(e) => setFormData(prev => ({ ...prev, incidentTime: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="zone">Zone</Label>
                    <Select 
                      value={formData.zoneId}
                      onValueChange={(value) => setFormData(prev => ({ ...prev, zoneId: value }))}
                    >
                      <SelectTrigger id="zone">
                        <SelectValue placeholder="Select zone" />
                      </SelectTrigger>
                      <SelectContent>
                        {zones.map(zone => (
                          <SelectItem key={zone.id} value={zone.id}>{zone.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="location">Location</Label>
                  <div className="relative">
                    <Input 
                      id="location" 
                      placeholder="Enter location or address" 
                      className="pr-10" 
                      value={formData.location}
                      onChange={(e) => setFormData(prev => ({ ...prev, location: e.target.value }))}
                      required
                    />
                    <MapPin className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="complainantName">Complainant Name</Label>
                  <Input 
                    id="complainantName" 
                    placeholder="Full name of complainant" 
                    value={formData.complainantName}
                    onChange={(e) => setFormData(prev => ({ ...prev, complainantName: e.target.value }))}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="complainantPhone">Phone</Label>
                    <Input 
                      id="complainantPhone" 
                      placeholder="Phone number" 
                      value={formData.complainantPhone}
                      onChange={(e) => setFormData(prev => ({ ...prev, complainantPhone: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="complainantEmail">Email</Label>
                    <Input 
                      id="complainantEmail" 
                      type="email"
                      placeholder="Email address" 
                      value={formData.complainantEmail}
                      onChange={(e) => setFormData(prev => ({ ...prev, complainantEmail: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="accusedName">Accused Name (if known)</Label>
                  <Input 
                    id="accusedName" 
                    placeholder="Name of accused" 
                    value={formData.accusedName}
                    onChange={(e) => setFormData(prev => ({ ...prev, accusedName: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="description">Description</Label>
                  <textarea 
                    id="description"
                    className="w-full min-h-[100px] rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    placeholder="Detailed description of the incident..."
                    value={formData.description}
                    onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                    required
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit">Create FIR</Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 border border-destructive rounded-lg text-destructive text-sm">
          {error}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-sm text-muted-foreground">Total FIRs</div>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-sm text-muted-foreground">Filed</div>
            <div className="text-2xl font-bold text-destructive">{stats.filed}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-sm text-muted-foreground">Under Investigation</div>
            <div className="text-2xl font-bold text-warning">{stats.investigating}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-sm text-muted-foreground">Closed</div>
            <div className="text-2xl font-bold text-success">{stats.closed}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-4 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by FIR ID, location, or complainant..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={selectedCrimeType} onValueChange={setSelectedCrimeType}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <Filter className="h-4 w-4 mr-2" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {crimeTypes.map(type => (
                  <SelectItem key={type} value={type}>{type}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {statuses.map(status => (
                  <SelectItem key={status} value={status}>
                    {status === "All Status" ? status : getStatusDisplay(status)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* FIR Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">FIR Records ({filteredFirs.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">FIR ID</th>
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Crime Type</th>
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground hidden md:table-cell">Date & Time</th>
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground hidden lg:table-cell">Location</th>
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground hidden xl:table-cell">Complainant</th>
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Status</th>
                  <th className="text-right py-3 px-4 text-sm font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredFirs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-muted-foreground">
                      No FIRs found. Create one to get started.
                    </td>
                  </tr>
                ) : (
                  filteredFirs.map((fir) => (
                    <tr key={fir.id} className="border-b border-border last:border-0 hover:bg-muted/50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-muted-foreground" />
                          <span className="font-medium text-foreground">{fir.firNumber}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-foreground">{fir.incidentType}</td>
                      <td className="py-3 px-4 text-muted-foreground hidden md:table-cell">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {new Date(fir.incidentDate).toLocaleDateString()} {fir.incidentTime || ""}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-muted-foreground hidden lg:table-cell">
                        <div className="flex items-center gap-1 max-w-[200px] truncate">
                          <MapPin className="h-3 w-3 flex-shrink-0" />
                          {fir.location}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-muted-foreground hidden xl:table-cell">
                        {fir.complainantName}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          fir.status === "FILED" ? "bg-destructive/10 text-destructive" :
                          fir.status === "UNDER_INVESTIGATION" ? "bg-warning/10 text-warning-foreground" :
                          fir.status === "CLOSED" ? "bg-success/10 text-success" :
                          fir.status === "DRAFT" ? "bg-muted text-muted-foreground" :
                          "bg-primary/10 text-primary"
                        }`}>
                          {getStatusDisplay(fir.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem className="gap-2" onSelect={() => openFir(fir, "details")}>
                              <Eye className="h-4 w-4" /> View Details
                            </DropdownMenuItem>
                            {fir.latitude != null && fir.longitude != null && (
                              <DropdownMenuItem className="gap-2" asChild>
                                <a
                                  href={`https://www.openstreetmap.org/?mlat=${fir.latitude}&mlon=${fir.longitude}#map=17/${fir.latitude}/${fir.longitude}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  <MapPin className="h-4 w-4" /> View on Map
                                </a>
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem className="gap-2" onSelect={() => openFir(fir, "assign")}>
                              <UserPlus className="h-4 w-4" /> {fir.assignedToId ? "Reassign Officer" : "Assign Officer"}
                            </DropdownMenuItem>
                            <DropdownMenuItem className="gap-2" onSelect={() => openFir(fir, "status")}>
                              <Pencil className="h-4 w-4" /> Update Status
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!firDialog} onOpenChange={(o) => { if (!o && !dialogBusy) setFirDialog(null) }}>
        {firDialog && (
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                <span className="font-mono">{firDialog.fir.firNumber}</span>
                <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium">{getStatusDisplay(firDialog.fir.status)}</span>
              </DialogTitle>
              <DialogDescription>
                {firDialog.mode === "assign" ? "Assign an investigating officer." : firDialog.mode === "status" ? "Update the investigation status." : `${firDialog.fir.incidentType} · ${firDialog.fir.location}`}
              </DialogDescription>
            </DialogHeader>

            {firDialog.mode === "details" && (
              <div className="space-y-4 text-sm">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                  <div><dt className="text-xs text-muted-foreground">Incident date</dt><dd className="font-medium">{new Date(firDialog.fir.incidentDate).toLocaleDateString("en-IN")}{firDialog.fir.incidentTime ? ` ${firDialog.fir.incidentTime}` : ""}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Zone</dt><dd className="font-medium">{firDialog.fir.zone?.name ?? "Not linked"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Complainant</dt><dd className="font-medium">{firDialog.fir.complainantName}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Contact</dt><dd className="font-medium break-all">{[firDialog.fir.complainantPhone, firDialog.fir.complainantEmail].filter(Boolean).join(" · ") || "Not given"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Accused</dt><dd className="font-medium">{firDialog.fir.accusedName || "Unknown"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Investigating officer</dt><dd className="font-medium">{firDialog.fir.assignedTo?.name || officerName(firDialog.fir.assignedToId) || "Unassigned"}</dd></div>
                </dl>
                {firDialog.fir.description && (
                  <div><p className="text-xs text-muted-foreground">Description</p><p className="mt-1 whitespace-pre-wrap">{firDialog.fir.description}</p></div>
                )}
                {firDialog.fir.investigationNotes && (
                  <div><p className="text-xs text-muted-foreground">Investigation notes</p><p className="mt-1 whitespace-pre-wrap">{firDialog.fir.investigationNotes}</p></div>
                )}
                {firDialog.fir.closureReason && (
                  <div><p className="text-xs text-muted-foreground">Closure reason</p><p className="mt-1 whitespace-pre-wrap">{firDialog.fir.closureReason}</p></div>
                )}
                {!!firDialog.fir.evidence?.length && (
                  <div>
                    <p className="text-xs text-muted-foreground">Evidence</p>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {firDialog.fir.evidence.map((e, i) => (
                        <a key={i} href={e.image} target="_blank" rel="noopener noreferrer" download={e.name || `evidence-${i + 1}.jpg`}
                          className="block overflow-hidden rounded-lg border border-border">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={e.image} alt={e.name || `Evidence ${i + 1}`} className="aspect-square w-full object-cover" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
                {firDialog.fir.latitude != null && firDialog.fir.longitude != null && (
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${firDialog.fir.latitude}&mlon=${firDialog.fir.longitude}#map=17/${firDialog.fir.latitude}/${firDialog.fir.longitude}`}
                    target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                  >
                    <ExternalLink className="h-4 w-4" /> Open location in OpenStreetMap
                  </a>
                )}
              </div>
            )}

            {firDialog.mode === "assign" && (
              <div className="space-y-2">
                <Label>Investigating officer</Label>
                <Select value={dialogOfficer} onValueChange={setDialogOfficer}>
                  <SelectTrigger><SelectValue placeholder="Select officer" /></SelectTrigger>
                  <SelectContent>
                    {officers.map((o) => <SelectItem key={o.id} value={o.id}>{o.name || o.email}</SelectItem>)}
                  </SelectContent>
                </Select>
                {officers.length === 0 && <p className="text-xs text-muted-foreground">No officers available.</p>}
              </div>
            )}

            {firDialog.mode === "status" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Status</Label>
                  <Select value={dialogStatus} onValueChange={setDialogStatus}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {FIR_STATUSES.map((st) => <SelectItem key={st} value={st}>{getStatusDisplay(st)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="fir-notes">Investigation notes</Label>
                  <Textarea id="fir-notes" rows={4} maxLength={5000} value={dialogNotes} onChange={(e) => setDialogNotes(e.target.value)} placeholder="Progress, statements recorded, next steps..." />
                </div>
                {dialogStatus === "CLOSED" && (
                  <div className="space-y-2">
                    <Label htmlFor="fir-reason">Closure reason *</Label>
                    <Input id="fir-reason" maxLength={500} value={dialogReason} onChange={(e) => setDialogReason(e.target.value)} placeholder="Charge sheet filed, accused arrested..." />
                  </div>
                )}
              </div>
            )}

            <DialogFooter className="gap-2 sm:gap-0">
              {firDialog.mode === "details" ? (
                <>
                  <Button variant="outline" onClick={() => openFir(firDialog.fir, "assign")}><UserPlus className="mr-2 h-4 w-4" /> Assign</Button>
                  <Button onClick={() => openFir(firDialog.fir, "status")}><Pencil className="mr-2 h-4 w-4" /> Update status</Button>
                </>
              ) : (
                <>
                  <Button variant="outline" disabled={dialogBusy} onClick={() => setFirDialog(null)}>Cancel</Button>
                  <Button disabled={dialogBusy} onClick={saveFirDialog}>
                    {dialogBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save
                  </Button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
