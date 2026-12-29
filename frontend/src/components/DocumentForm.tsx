import type {
  DocumentDto,
  DocumentInput,
  MetadataSuggestion,
  UpdateDocumentRequest,
} from '@shared/contracts';
import { useEffect, useId, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useDocument } from '../hooks/useDocument';
import { useDocumentMutations } from '../hooks/useDocumentMutations';
import { useFacets } from '../hooks/useFacets';
import { useFileSuggestion } from '../hooks/useFileSuggestion';
import { useHealth } from '../hooks/useHealth';
import { useNeedsMetadata } from '../hooks/useNeedsMetadata';
import { api } from '../lib/api';
import { ApiRequestError, duplicateId, fieldErrors } from '../lib/api-error';
import { displayToIso, isoToDisplay } from '../lib/dates';
import { Banner } from './ui/Banner';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import { Field } from './ui/Field';
import { Input } from './motion/input';

type Props = {
  onDone: (doc: DocumentDto) => void;
  onClose: () => void;
  /** Moves on to the next document that needs details without saving this one. */
  onSkip?: () => void;
  onOpenExisting: (id: number) => void;
} & ({ mode: 'upload' } | { mode: 'edit'; document: DocumentDto });

interface Values {
  typeId: string;
  docNumber: string;
  issuedDate: string;
  effectiveDate: string;
  issuingBody: string;
  signer: string;
  summary: string;
}
type Errors = Partial<Record<keyof Values | 'file', React.ReactNode>>;

const DATE_ERROR = 'Use a real date in DD-MM-YYYY.';

function initialValues(doc?: DocumentDto): Values {
  return {
    typeId: doc ? String(doc.type.id) : '',
    docNumber: doc?.docNumber ?? '',
    issuedDate: doc ? isoToDisplay(doc.issuedDate) : '',
    effectiveDate: doc?.effectiveDate ? isoToDisplay(doc.effectiveDate) : '',
    issuingBody: doc?.issuingBody ?? '',
    signer: doc?.signer ?? '',
    summary: doc?.summary ?? '',
  };
}

/** "This PDF is already stored as <number>" with a button that opens that document. */
function ExistingLink({
  id,
  text,
  onOpen,
}: {
  id: number;
  text: (number: string) => string;
  onOpen: (id: number) => void;
}) {
  const existing = useDocument(id);
  return (
    <>
      {text(existing.data?.docNumber ?? `document ${id}`)}{' '}
      <button type="button" className="link-button" onClick={() => onOpen(id)}>
        Open existing document
      </button>
    </>
  );
}

export function DocumentForm(props: Props) {
  const { mode, onDone, onClose, onSkip, onOpenExisting } = props;
  const editing = props.mode === 'edit' ? props.document : undefined;
  const [values, setValues] = useState<Values>(() => initialValues(editing));
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const facets = useFacets();
  const health = useHealth();
  const flagged = editing?.needsMetadata === true;
  const needing = useNeedsMetadata(flagged).data ?? [];
  const hasNext = flagged && editing !== undefined && needing.some((d) => d.id > editing.id);
  const { create, update } = useDocumentMutations();
  const pending = create.isPending || update.isPending;
  // fields the user typed in themselves; a suggestion never overwrites them
  const [touched, setTouched] = useState<ReadonlySet<keyof Values>>(new Set());
  const [note, setNote] = useState<string | null>(null);
  const latest = useRef({ values, touched, types: facets.data?.types ?? [] });
  useEffect(() => {
    latest.current = { values, touched, types: facets.data?.types ?? [] };
  });
  const setText = (key: keyof Values) => (value: string) => {
    setTouched((t) => new Set(t).add(key));
    setValues((v) => ({ ...v, [key]: value }));
  };
  const set = (key: keyof Values) => (e: { target: { value: string } }) => setText(key)(e.target.value);

  // what the last suggestion put in each field, so a newer suggestion may replace it
  const auto = useRef<Partial<Values>>({});

  /** Fills untouched fields (empty or suggested ones, when uploading) and says what it did. */
  const applySuggestion = (s: MetadataSuggestion) => {
    const { touched, types } = latest.current;
    const type = types.find((t) => t.code === s.typeCode);
    const wanted: Partial<Values> = {
      ...(type ? { typeId: String(type.id) } : {}),
      ...(s.docNumber ? { docNumber: s.docNumber } : {}),
      ...(s.issuedDate ? { issuedDate: isoToDisplay(s.issuedDate) } : {}),
      ...(s.effectiveDate ? { effectiveDate: isoToDisplay(s.effectiveDate) } : {}),
      ...(s.issuingBody ? { issuingBody: s.issuingBody } : {}),
      ...(s.signer ? { signer: s.signer } : {}),
      ...(s.summary ? { summary: s.summary } : {}),
    };
    const canFill = (v: Values, key: keyof Values) =>
      !touched.has(key) && (mode !== 'upload' || v[key] === '' || v[key] === auto.current[key]);
    const keys = Object.keys(wanted) as (keyof Values)[];
    const filled = keys.some((key) => canFill(latest.current.values, key));
    // decided on the newest values, so a key typed meanwhile is not lost
    setValues((v) => {
      const next = { ...v };
      for (const key of keys) {
        if (!canFill(v, key)) continue;
        next[key] = wanted[key] as string;
        auto.current[key] = wanted[key];
      }
      return next;
    });
    setNote(
      filled
        ? 'Filled from the first page. Check each field before saving.'
        : 'Nothing could be read from the first page.',
    );
  };

  const fileSuggestion = useFileSuggestion(file, (s) => {
    if (!s.duplicateOf && Object.keys(s).length > 0) applySuggestion(s);
  });
  const duplicateOf =
    fileSuggestion.status === 'ready' ? fileSuggestion.suggestion.duplicateOf : undefined;

  const [reading, setReading] = useState(false);
  const readPdf = async () => {
    if (!editing) return;
    setReading(true);
    try {
      applySuggestion(
        await api('GET /api/documents/:id/metadata-suggestion', { params: { id: editing.id } }),
      );
    } catch {
      setNote('Nothing could be read from the first page.');
    } finally {
      setReading(false);
    }
  };

  // The visible name always comes from this state, and an emptied picker clears it.
  const pick = (f: File | null | undefined) => {
    setFile(f ?? null);
    if (mode === 'upload') {
      // values the previous PDF suggested must not outlive it
      const old = auto.current;
      auto.current = {};
      const blank = initialValues(undefined);
      setValues((v) => {
        const next = { ...v };
        for (const key of Object.keys(old) as (keyof Values)[])
          if (v[key] === old[key]) next[key] = blank[key];
        return next;
      });
    }
    setNote(null);
    setErrors((e) => ({ ...e, file: undefined }));
  };
  const fileId = useId();

  const validate = (): Errors => {
    const e: Errors = {};
    if (mode === 'upload') {
      const max = health.data?.maxUploadBytes;
      if (!file) e.file = 'Choose a PDF file.';
      else if (!/\.pdf$/i.test(file.name)) e.file = 'Only PDF files are accepted.';
      else if (max !== undefined && file.size > max)
        e.file = `This file is over ${Math.floor(max / 1048576)} MB.`;
    }
    if (!values.typeId) e.typeId = 'Choose a document type.';
    if (!values.docNumber.trim()) e.docNumber = 'Enter the document number.';
    if (!values.issuingBody.trim()) e.issuingBody = 'Enter the issuing body.';
    if (!values.summary.trim()) e.summary = 'Enter a summary.';
    if (!values.issuedDate.trim()) e.issuedDate = 'Enter the issued date (DD-MM-YYYY).';
    else if (!displayToIso(values.issuedDate)) e.issuedDate = DATE_ERROR;
    if (values.effectiveDate.trim() && !displayToIso(values.effectiveDate))
      e.effectiveDate = DATE_ERROR;
    return e;
  };

  const fail = (err: unknown) => {
    if (!(err instanceof ApiRequestError)) {
      setBanner('Something went wrong. Try again.');
      return;
    }
    const existing = duplicateId(err);
    switch (err.code) {
      case 'VALIDATION_FAILED':
        setErrors(fieldErrors(err));
        break;
      case 'NOT_A_PDF':
      case 'FILE_TOO_LARGE':
        setErrors({ file: err.message });
        break;
      case 'DUPLICATE_FILE':
        if (existing !== null)
          setErrors({
            file: (
              <ExistingLink
                id={existing}
                text={(n) => `This PDF is already stored as ${n}.`}
                onOpen={onOpenExisting}
              />
            ),
          });
        break;
      case 'DUPLICATE_NUMBER':
        if (existing !== null)
          setErrors({
            docNumber: (
              <ExistingLink
                id={existing}
                text={() => 'A document with this type and number already exists.'}
                onOpen={onOpenExisting}
              />
            ),
          });
        break;
      default:
        setBanner(err.message);
    }
  };

  const toInput = (): DocumentInput => ({
    typeId: Number(values.typeId),
    docNumber: values.docNumber.trim(),
    issuedDate: displayToIso(values.issuedDate) as string,
    effectiveDate: values.effectiveDate.trim() ? displayToIso(values.effectiveDate) : null,
    issuingBody: values.issuingBody.trim(),
    signer: values.signer.trim() || null,
    summary: values.summary.trim(),
  });

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (pending) return;
    setBanner(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const input = toInput();
    try {
      if (editing) {
        const original: DocumentInput = {
          typeId: editing.type.id,
          docNumber: editing.docNumber,
          issuedDate: editing.issuedDate,
          effectiveDate: editing.effectiveDate,
          issuingBody: editing.issuingBody,
          signer: editing.signer,
          summary: editing.summary,
        };
        const body: UpdateDocumentRequest = {};
        for (const key of Object.keys(input) as (keyof DocumentInput)[]) {
          if (input[key] !== original[key]) (body as Record<string, unknown>)[key] = input[key];
        }
        if (Object.keys(body).length === 0) {
          onClose();
          return;
        }
        onDone(await update.mutateAsync({ id: editing.id, body }));
      } else {
        onDone(await create.mutateAsync({ input, file: file as File }));
      }
    } catch (err) {
      fail(err);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    pick(e.dataTransfer.files[0]);
  };

  const submitLabel = editing ? (hasNext ? 'Save and next' : 'Save changes') : 'Upload document';
  return (
    <Dialog
      title={editing ? 'Edit document' : 'Upload document'}
      onClose={onClose}
      closable={!pending}
      docked={editing !== undefined}
    >
      <form className="doc-form" onSubmit={(e) => void submit(e)} noValidate>
        {banner && <Banner tone="danger">{banner}</Banner>}
        {!editing && (
          <div className="ui-field">
            <label htmlFor={fileId}>PDF file</label>
            <div
              className="drop-area"
              data-testid="drop-area"
              onDragOver={(e) => e.preventDefault()}
              onDrop={onDrop}
            >
              <span>{file ? file.name : 'Drop a PDF here, or'}</span>
              <Button onClick={() => fileInput.current?.click()}>Choose PDF</Button>
              <input
                id={fileId}
                ref={fileInput}
                className="sr-only"
                type="file"
                accept="application/pdf,.pdf"
                aria-describedby={errors.file ? `${fileId}-error` : undefined}
                aria-invalid={errors.file ? true : undefined}
                onChange={(e) => pick(e.target.files?.[0])}
              />
            </div>
            {errors.file && (
              <p id={`${fileId}-error`} className="ui-error">
                {errors.file}
              </p>
            )}
            {duplicateOf && (
              <p role="status" className="ui-hint">
                <ExistingLink
                  id={duplicateOf.id}
                  text={(n) => `This PDF is already stored as ${n}.`}
                  onOpen={onOpenExisting}
                />
              </p>
            )}
          </div>
        )}
        {flagged && needing.length > 1 && (
          <p className="ui-hint">{needing.length} documents still need details.</p>
        )}
        {editing?.needsMetadata && (
          <div className="ui-field">
            <Button disabled={reading} onClick={() => void readPdf()}>
              Apply suggestions from the PDF
            </Button>
          </div>
        )}
        {note && !duplicateOf && (
          <p role="status" className="ui-hint">
            {note}
          </p>
        )}
        <Field label="Document type" error={errors.typeId}>
          <select value={values.typeId} onChange={set('typeId')}>
            <option value="">Choose a type</option>
            {(facets.data?.types ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.nameVi}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Document number" error={errors.docNumber}>
          <Input value={values.docNumber} onChange={setText('docNumber')} autoComplete="off" />
        </Field>
        <Field label="Issuing body" error={errors.issuingBody}>
          <Input
            value={values.issuingBody}
            onChange={setText('issuingBody')}
            list="issuing-bodies"
            autoComplete="off"
          />
        </Field>
        <datalist id="issuing-bodies">
          {(facets.data?.issuingBodies ?? []).map((b) => (
            <option key={b.name} value={b.name} />
          ))}
        </datalist>
        <div className="form-row">
          <Field label="Issued date" error={errors.issuedDate} hint="DD-MM-YYYY">
            <Input
              value={values.issuedDate}
              onChange={setText('issuedDate')}
              placeholder="DD-MM-YYYY"
              inputMode="numeric"
            />
          </Field>
          <Field label="Effective date" error={errors.effectiveDate} hint="DD-MM-YYYY, optional">
            <Input
              value={values.effectiveDate}
              onChange={setText('effectiveDate')}
              placeholder="DD-MM-YYYY"
              inputMode="numeric"
            />
          </Field>
        </div>
        <Field label="Signer" error={errors.signer}>
          <Input value={values.signer} onChange={setText('signer')} autoComplete="off" />
        </Field>
        <Field label="Summary" error={errors.summary}>
          <textarea value={values.summary} onChange={set('summary')} rows={3} />
        </Field>
        <div className="form-actions">
          <Button disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          {hasNext && onSkip && (
            <Button disabled={pending} onClick={onSkip}>
              Skip
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={pending || !!duplicateOf}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
