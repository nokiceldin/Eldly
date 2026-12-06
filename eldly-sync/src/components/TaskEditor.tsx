import TaskColorPicker from './TaskColorPicker';
import {enabledTaskColors,type TaskColorSettings} from '../taskColors';
import NumberInput from './NumberInput';
import { useState, useRef, useEffect, type ReactNode } from "react";
import {
  Repeat2,
  ChevronDown,
  Star,
  Trash2,
  Check,
} from "lucide-react";
import {
  type Task,
  type Routine,
  parse,
  localDay,
  uid,
  parseWeeklyTitle,
  parseSchoolWeeks,
} from "../engine";
import ModalClose from "./ModalClose";
const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export default function Editor({
  editor,
  categories,
  colorSettings,
  routineSource,
  close,
  onSave,
  onDelete,
  extraActions,
}: {
  editor: { task?: Task; routine?: Routine; date: string; deadline?: boolean; quick?: boolean };
  categories: string[];
  colorSettings?: TaskColorSettings;
  routineSource?:Routine;
  extraActions?: ReactNode;
  close: () => void;
  onSave: (t?: Task, r?: Routine) => void;
  onDelete: () => void;
}) {
  const source = editor.task || editor.routine;
  const isExisting = !!source?.title;
  const [title, setTitle] = useState(source?.title || "");
  const [color,setColor]=useState(source?.color);
  const [type, setType] = useState(
    editor.routine
      ? "routine"
      : editor.deadline || editor.task?.deadline
        ? "deadline"
        : "task",
  );
  const [category, setCategory] = useState(source?.category || "");
  const [date, setDate] = useState(
    editor.task?.scheduled || editor.routine?.start || editor.date,
  );
  const [due, setDue] = useState(editor.task?.due || "");
  const [completedOn,setCompletedOn]=useState(editor.task?.completed||"");
  const [notes, setNotes] = useState(source?.notes || "");
  const [carry, setCarry] = useState(source?.carry ?? true);
  const [important, setImportant] = useState(source?.important || false);
  const [frequency, setFrequency] = useState<Routine["frequency"]>(
    editor.routine?.frequency || routineSource?.frequency || "weekly",
  );
  const [interval, setInterval] = useState(editor.routine?.interval || routineSource?.interval || 1);
  const originalRoutine=editor.routine||routineSource;
  const [monthlyDay, setMonthlyDay] = useState(originalRoutine?.monthDay ?? parse(originalRoutine?.start || date).getDate());
  const [weekdaysSelected, setWeekdays] = useState(
    editor.routine?.weekdays || routineSource?.weekdays || [(parse(date).getDay() + 6) % 7],
  );
  const [schoolWeeksText, setSchoolWeeksText] = useState(
    originalRoutine?.schoolWeeks?.join(", ") || "",
  );
  const selectedSchoolWeeks = parseSchoolWeeks(schoolWeeksText);
  const [dueOffset, setDueOffset] = useState(
    originalRoutine?.dueOffsetDays?.toString() || "",
  );
  const [confirmDelete,setConfirmDelete]=useState(false);
  const [advanced, setAdvanced] = useState(false);
  const dialog = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab") {
        const elements = Array.from(
          dialog.current?.querySelectorAll<HTMLElement>(
            "button,input,select,textarea",
          ) || [],
        ).filter((x) => !x.hasAttribute("disabled"));
        const first = elements[0],
          last = elements[elements.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handler);
      document.body.style.overflow = "";
      previous?.focus();
    };
  }, []);
  return (
    <div className="modal-backdrop" onClick={close}>
      <section
        ref={dialog}
        className={"modal editor" + (editor.quick ? " quick-task-editor" : "")}
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-title"
        onClick={(e) => e.stopPropagation()}
      >
        <ModalClose close={close} />

        <h2 id="editor-title">
          {editor.quick ? "New task" : isExisting ? "Edit task" : "What’s on your mind?"}
        </h2>
        <p className="editor-subtitle">{editor.quick ? "Give it a name and choose a day." : "Choose when it happens. Make room for what matters."}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (
              !parseWeeklyTitle(title).title ||
              (type === "routine" &&
                frequency === "weeks" &&
                !selectedSchoolWeeks)
            )
              return;
            if (type === "routine") {
              onSave(undefined, {
                ...originalRoutine,
                id: editor.routine?.id || editor.task?.routineId || uid(),
                title: title.trim(),
                color,
                category,
                notes,
                start: date,
                weekdays: frequency==='monthly'?[]:weekdaysSelected,
                monthDay:frequency==='monthly'?monthlyDay:undefined,
                frequency,
                interval,
                schoolWeeks:
                  frequency === "weeks"
                    ? selectedSchoolWeeks || undefined
                    : undefined,
                dueOffsetDays: dueOffset === "" ? undefined : Number(dueOffset),
                paused: originalRoutine?.paused || false,
                pausedFrom: originalRoutine?.pausedFrom,
                skipped: originalRoutine?.skipped,
                carry,
                important,
                sample: source?.sample,
              });
            } else {
              const t = editor.task;
              onSave({
                id: t?.id || uid(),
                title: title.trim(),
                color,
                category,
                notes,
                scheduled: date,
                original: t?.original || date,
                due: type === "deadline" ? due || date : due || undefined,
                carry,
                important,
                deadline: type === "deadline",
                completed: completedOn||undefined,
                routineId: t?.routineId,
                order: t?.order ?? Date.now(),
                sample: t?.sample,
              });
            }
          }}
        >
          <label>
            Task name
            <input
              autoFocus
              required
              placeholder={editor.quick ? "Task name" : "e.g. A little progress on my project"}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={250}
            />
          </label>
          {!editor.quick && <div className="schedule-card">
            <div className="schedule-heading"><Repeat2 size={17} /><span>Schedule & repeat</span></div>
            <label className="repeat-label">Repeat
              <select aria-label="Repeat" value={type === 'routine' ? frequency : type === 'deadline' ? 'deadline' : 'none'} onChange={e => {
                if (e.target.value === 'none') setType(editor.task?.deadline ? 'deadline' : 'task');
                else if (e.target.value === 'deadline') setType('deadline');
                else { setType('routine'); setFrequency(e.target.value as Routine['frequency']); if(e.target.value === 'days' && interval === 1) setInterval(2); }
              }}>
                {!editor.routine && <option value="none">{routineSource ? 'Keep current schedule · edit this occurrence' : 'Does not repeat'}</option>}
                {!editor.routine && !routineSource && <option value="deadline">Important date · one-time</option>}
                <option value="daily">Every day</option>
                <option value="days">Every few days</option>
                <option value="weekly">Every week</option>
                <option value="monthly">Every month · same date</option>
                <option value="interval">Every few weeks</option>
                <option value="odd">Every odd school week</option>
                <option value="even">Every even school week</option>
                <option value="weeks">Specific school weeks</option>
              </select>
            </label>
            {routineSource && type === 'routine' && <p className="schedule-hint">Changes apply to upcoming occurrences. Completed history stays saved.</p>}
          </div>}

          <div className="form-grid">
            <label>
              {type === "deadline"
                ? "Due date"
                : type === "routine"
                  ? "Starts on"
                  : "Scheduled for"}
              <input
                type="date"
                required
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  if (type === "deadline") setDue(e.target.value);
                }}
              />
            </label>
            {!editor.quick && <label>
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">No category</option>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>}
          </div>
          {type === "routine" && (

            <div className="recurrence-fields">
              {frequency === 'monthly' && <>
                <label>Day of the month<select aria-label="Day of the month" value={monthlyDay} onChange={e => setMonthlyDay(Number(e.target.value))}>
                  {Array.from({length:31}, (_,i) => <option key={i+1} value={i+1}>{i+1}</option>)}
                </select></label>
                <p className="schedule-hint">Repeats on day {monthlyDay} of each month. Shorter months use their last day.</p>
              </>}
              {frequency === 'days' && <>
                <div className="interval-presets" role="group" aria-label="Repeat every number of days">
                  {[2,3,4,5].map(n => <button type="button" key={n} className={interval===n?'selected':''} aria-pressed={interval===n} onClick={()=>setInterval(n)}>Every {n} days</button>)}
                </div>
                <label>Repeat every (days)<NumberInput min="1" max="365" required value={interval} onChange={e=>setInterval(Number(e.target.value))}/></label>
                <p className="schedule-hint">Every {interval} {interval===1?'day':'days'}, starting on your selected date.</p>
              </>}
              {frequency === "weeks" && (
                <label>
                  School weeks
                  <input
                    value={schoolWeeksText}
                    onChange={(e) => setSchoolWeeksText(e.target.value)}
                    placeholder="4, 7, 9, 12"
                    inputMode="text"
                    required
                    aria-invalid={!selectedSchoolWeeks}
                  />
                </label>
              )}
              {frequency === "interval" && (
                <label>
                  Repeat every (weeks)
                  <NumberInput
                    min="1"
                    max="104"
                    required
                    value={interval}
                    onChange={(e) => setInterval(Number(e.target.value))}
                  />
                </label>
              )}
              {frequency !== "daily" && frequency !== "days" && frequency !== "monthly" && (
                <div className="weekday-picks" role="group" aria-label="Repeat on weekdays">
                  {weekdays.map((day, i) => (
                    <button
                      type="button"
                      aria-label={day}
                      aria-pressed={weekdaysSelected.includes(i)}
                      className={weekdaysSelected.includes(i) ? "selected" : ""}
                      key={day}
                      onClick={() =>
                        setWeekdays((w) =>
                          w.includes(i) ? w.filter((x) => x !== i) : [...w, i],
                        )
                      }
                    >
                      {day.slice(0, 3)}
                    </button>
                  ))}
                </div>
              )}
              {frequency !== "daily" && frequency !== "days" && frequency !== "monthly" && !weekdaysSelected.length && (
                <p className="late-label">Choose at least one day.</p>
              )}
            </div>
          )}
          <fieldset className="task-editor-colors"><legend>Text color</legend><TaskColorPicker colors={[...new Set([...enabledTaskColors(colorSettings),...(color?[color]:[])])]} value={color} onChange={setColor}/>{editor.task?.routineId&&<small>Applies to every occurrence of this repeating task.</small>}</fieldset>
          {!editor.quick && <button
            className="advanced-button"
            type="button"
            aria-expanded={advanced}
            onClick={() => setAdvanced(!advanced)}
          >
            {advanced ? "Fewer details" : "Add a few details"}
            <ChevronDown size={15} />
          </button>}
          {advanced && (
            <>
              {type === "routine" && (
                <label>
                  Due date
                  <select
                    value={dueOffset}
                    onChange={(e) => setDueOffset(e.target.value)}
                  >
                    <option value="">No separate due date</option>
                    {Array.from({ length: 22 }, (_, i) => i - 7).map((n) => (
                      <option key={n} value={n}>
                        {n === 0
                          ? "Same day as the work"
                          : `${Math.abs(n)} ${Math.abs(n) === 1 ? "day" : "days"} ${n < 0 ? "before" : "after"} the work day`}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {editor.task && !editor.task.completed && <label>Completed on<input type="date" max={localDay()} value={completedOn} onChange={e=>setCompletedOn(e.target.value)}/></label>}
              <label>
                Notes
                <textarea
                  placeholder="Anything you’d like to remember…"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>
              {type === "task" && (
                <label>
                  Due date (optional)
                  <input
                    type="date"
                    value={due}
                    onChange={(e) => setDue(e.target.value)}
                  />
                </label>
              )}
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={carry}
                  onChange={(e) => setCarry(e.target.checked)}
                />{" "}
                Automatically carry unfinished tasks forward
              </label>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={important}
                  onChange={(e) => setImportant(e.target.checked)}
                />
                <Star size={16} /> Mark as important
              </label>
            </>
          )}
          {editor.task?.completed && <label>Completed on<input type="date" max={localDay()} value={completedOn} onChange={e=>setCompletedOn(e.target.value)}/></label>}
          {extraActions}
          {confirmDelete&&<div className="task-delete-confirm" role="alert"><p>{editor.routine?"Stop future occurrences of this routine?":"Delete this task?"}</p><button type="button" className="danger" onClick={onDelete}>Confirm delete</button><button type="button" onClick={()=>setConfirmDelete(false)}>Keep it</button></div>}
          <div className="form-actions">
            {isExisting && (
              <button
                type="button"
                className="icon-button danger"
                aria-label="Delete task or future routine"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={19} />
              </button>
            )}
            <button type="button" className="secondary" onClick={close}>
              Cancel
            </button>
            <button
              className="primary"
              disabled={
                type === "routine" &&
                ((frequency !== "daily" && frequency !== "days" && frequency !== "monthly" && !weekdaysSelected.length) ||
                  (frequency === "weeks" && !selectedSchoolWeeks))
              }
            >
              <Check size={17} />
              {isExisting
                ? "Save changes"
                : "Add " +
                  (type === "routine"
                    ? "routine"
                    : type === "deadline"
                      ? "date"
                      : "task")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
