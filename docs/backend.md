# Backend and frontend overview

This is a conceptual guide for people and AI assistants working on a frontend such as Realm. It describes the current backend sandbox. You can view the sandbox at https://trainer-test.thetamusic.com/ssi/tachikawa/ostest/backend/index.html

## Division of roles

The backend maintains courses, learning content and student learning history. It selects questions for a requested course, instrument and level, records answer outcomes, and stores a frontend's saved playthrough. It supplies data; it does not decide how a game looks or how a student moves through it.

Backend ownership/decisions/responsibilities:

* Number of levels in a course
* Types of activities in a level (read, write, play, etc.)
* Generated question content (e.g. note progressions per instrument, rhythm features per level)

The frontend provides the student's experience: presentation, interaction, progression and feedback. It chooses a level and the number of questions of each available type, presents the returned questions, determines their outcomes, and reports those outcomes. It owns the meaning and structure of its game state, even though the backend can store that state for it.

Frontend ownership/decisions/responsibilities:

* Number of questions in a level and their ordering
* Is a level considered complete?

Separating these concerns makes course content easier to edit and allows different frontends to use the same course flexibly. It also leaves room for teachers to build custom courses in the future.

## Learning items and courses

A learning item is a named unit of learning the backend can track. Examples include reading C4, writing C4, playing C4 on a flute, and recognizing a quarter rest as a musical term. Reading and writing the same note are separate items; playing a note is also specific to an instrument. A student's history records results against items, allowing the backend to consider familiarity and past performance when selecting eligible non-rhythm content.

Rhythm is arranged differently. Its learning items represent features such as eighth notes, a quarter rest, a dotted-quarter pair, a triplet or a tie. The backend constructs a rhythm question from an ordered sequence of measures; each measure has an identity and a sequence of notes and rests, and adjacent measures can be tied. A measure can contain several tracked features, and the same feature can occur in different measures and questions. The frontend reports whether each measure was correct. The backend identifies the displayed features and records each feature once per measure, using the measure's outcome; a tie is correct only when both adjacent measures are correct. Rhythm selection follows the course's saved rhythm rules rather than weighting by student history.

Items exist separately from courses. A course organizes what is available at each level and, where relevant, for each instrument. The same item can be eligible in more than one course or level; its learning history is not a separate copy for each course. A course's structure describes its levels and available question types, while its content and eligibility determine what the backend can actually select. Availability in the structure alone does not guarantee that suitable content exists.

## Courses and frontends

A course describes learning availability and progression; a frontend is an application that presents learning. They are related when a frontend uses a course, but they are not the same thing. Multiple frontends can use the same course and make different choices about presentation and question counts. A frontend can use different courses by reading each course's structure instead of assuming a fixed set of levels or question types.

A saved playthrough belongs to a particular combination of student, frontend, course and instrument. It contains the frontend's versioned state and a structured summary of progress by level. The backend stores the state without interpreting its game-specific meaning. The frontend reports level progress separately so it can be understood independently of that state. Resetting a playthrough removes that saved game state and its level summaries, not the student's learning-item history.

## Communication flow

1. **Establish context.** The frontend has a student, course and instrument, and retrieves the course structure and saved playthrough together. If a compatible playthrough exists, it restores it; if none exists, it can start a new experience. An incompatible saved state needs explicit handling, not an assumed restart.
2. **Request questions.** For a new set, the frontend chooses a level and counts for available question types. The backend selects and returns structured questions using the requested context and applicable history and course rules. Generating a set does not itself record answers or save the set.
3. **Present and report.** The frontend presents each question and evaluates the response. It sends the outcome with its updated checkpoint and a complete progress snapshot for the affected level. The backend saves these together, returning a playthrough ID and revision for the next save.
4. **Continue or finish.** The frontend uses the saved revision for subsequent answers and marks the playthrough completed when appropriate. A later visit can retrieve the saved state. If a save response is lost or unclear, look up and reconcile the saved state before retrying: an answer can otherwise be counted twice.

## Communication flow details

The backend base URL is `https://trainer-test.thetamusic.com/ssi/tachikawa/ostest/backend/`; endpoint paths below are relative to it. GET values are query parameters; POST requests use JSON. The frontend needs the student, course and instrument IDs before this flow begins.

### 1. Get the course structure and playthrough together

`GET api/playthrough.php?student_id=...&frontend=...&course_id=...&instrument_id=...`

**Request:** The student, frontend identifier, course and instrument.

**Response:** A `course_structure` containing `course_id`, `course_name` and ordered `levels`, each with a level number and available `question_types`. It describes availability, not counts. The response also contains `playthrough: null` if none exists; otherwise it contains a playthrough with its `id`, `revision`, `status`, `state_version`, frontend-owned `state`, `summary`, and creation and update timestamps. The summary's `levels` array contains the latest reported progress for each level, in level order. A separate `legacy_summary` preserves any older generic summary, or is null. An empty levels array means no level progress has been reported. Completed playthroughs are returned too. Partial or invalid context and invalid course structures fail without a partial result. The frontend decides whether it understands the saved state.

### 2. Request questions

`POST api/questions.php`

**Request:** `student_id`, `course_id`, `instrument_id`, `level`, and a `counts` object specifying how many questions of each type to request. Counts must total 1–50 and positive counts must be for types available at that level.

**Response:** A `questions` array. Read and Write questions include an item ID and note; Play also identifies the instrument; Terms includes an item ID and term identifier. Rhythm questions contain a meter and ordered measures, each with a measure ID, sequence and optional tie to the next measure. The frontend should retain the returned identities and tie information for reporting answers.

### 3. Report an answer and save progress

`POST api/playthrough.php` with `action: "save"`

**Request:** The student, frontend, course and instrument; `playthrough_id` and `revision`; `status` (`in_progress` or `completed`); `state_version` and `state`; one `level_progress` snapshot; and one `answer`. For the first answer, both the playthrough ID and revision are `null`. For later answers, use the ID and latest revision returned by the backend.

`level_progress` has exactly three fields: `level`, which must be present in the course structure; `complete`, a frontend-determined boolean; and `questions`, an ordered array of up to 1,000 values. Each value is `true` for correct, `false` for incorrect or `null` for unanswered. The array length is the frontend-defined total for that level. For example, `{"level":1,"complete":false,"questions":[true,false,null]}` reports two answers out of three. Send the complete current snapshot for that level with every answer; it replaces that level's previous snapshot while leaving other levels intact. Creating or resetting a question set locally is reflected only after the next answer save.

For a non-rhythm answer, send the returned `item_id` and an `outcome` of `correct` or `wrong`. For rhythm, send `activity: "rhythm"`, the meter, and the ordered measures with each `measure_item_id`, boolean `correct`, and any returned `tied_to_next: true`. Preserve repeated measures as separate occurrences.

**Response:** On success, `ok: true` and a `playthrough` object containing its ID and new revision. The full saved state and accumulated level summary are returned by a later lookup, not by the save response. The answer, checkpoint and level snapshot are saved together.

### 4. Continue, finish or reset

Continuing and finishing use the same save endpoint; set the final save's status to `completed`. To reset, send `POST api/playthrough.php` with `action: "delete"`, `student_id`, `playthrough_id` and the latest `revision`. A successful deletion returns `ok: true` and leaves learning history intact.

Errors return an `error` message. Invalid requests generally return HTTP 400; a stale revision or conflicting first save returns 409, and a missing or another student's playthrough returns 404. A lost save response may mean the save succeeded: look up the playthrough and reconcile its state and revision before retrying.

The sandbox uses simulated identities and is intended for trusted dummy data. Its caller-supplied IDs do not provide production authentication or authorization.

## Follow a narrated demonstration

For a concrete example of these exchanges, open the [backend sandbox](https://trainer-test.thetamusic.com/ssi/tachikawa/ostest/backend/index.html) and use the student named Claude:

1. Choose Claude from the Student selector at the top of the page. This switches the sandbox to Claude's simulated student view.
2. Select Start playthrough. If a saved playthrough already exists, the button says Continue playthrough and resumes it instead.
3. Follow the narration as it displays the requests and responses. Choose Correct or Wrong for a question (for rhythm, choose an outcome for each measure), then select Report answer to see the save exchange. Continue through the demonstration as needed.

The demonstration records outcomes and saves progress for the active student. Reset progress removes the saved playthrough but keeps learning history.
