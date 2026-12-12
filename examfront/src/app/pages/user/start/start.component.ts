import { LocationStrategy } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { ActiveQuizSession, QuestionService } from 'src/app/services/question.service';
import { LoginService } from 'src/app/services/login.service';
import { ExamFeedbackDialogComponent, ExamFeedbackDialogData } from '../feedback/exam-feedback-dialog.component';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-start',
  templateUrl: './start.component.html',
  styleUrls: ['./start.component.css']
})
export class StartComponent implements OnInit, OnDestroy{
  [x: string]: any;

  qid:any;
  questions:any;

  marksGot=0;
  totalMarks=0;
  correctAnswers=0;
  attempted = 0;
  unattempted = 0;
  wrongAnswers = 0;
  percentage = 0;
  attemptId: number | null = null;
  isSubmit=false;
  user: any;

  timer:any;
  private timerInterval: any;
  private answerSaveInterval: any;
  private expiresAtEpochMs = 0;
  private sessionKey = '';
  private answersDirty = false;
  private answerSaveInProgress = false;
  private testCompleted = false;
  private evaluationStarted = false;
  private previousDocumentTitle = '';
  private handleOnline = () => {
    this.saveAnswersToServer();
    if (this.timer <= 0 && this.questions?.length) {
      this.evalQuiz();
    }
  };

  constructor(
    private locationSt: LocationStrategy,
    private _route: ActivatedRoute,
    private router: Router,
    private _question: QuestionService,
    private login: LoginService,
    private dialog: MatDialog
  ){}
  ngOnInit(): void {

    this.preventBackButton();
    this.qid = this._route.snapshot.params['qid'];
    this.user = this.login.getUser();
    this.sessionKey = `activeQuiz:${this.user?.userName || 'learner'}:${this.qid}`;
    window.addEventListener('online', this.handleOnline);
    if (history.state?.startNewAttempt) {
      const state = { ...history.state };
      delete state.startNewAttempt;
      history.replaceState(state, '', window.location.href);
      this.loadQuestionsForNewSession();
    } else {
      this.resumeOrStartQuiz();
    }
  }

  private resumeOrStartQuiz(): void {
    this._question.getActiveQuizSession(Number(this.qid)).subscribe({
      next: (session) => this.loadSessionQuestions(session),
      error: (error) => {
        if (error.status === 404) {
          this.loadQuestionsForNewSession();
          return;
        }
        if (error.status === 410) {
          Swal.fire('Test time expired', 'This test can no longer be resumed because its time limit has passed.', 'warning')
            .then(() => this.router.navigate(['/user-dashboard/0']));
          return;
        }
        console.error('Unable to check for a saved test', error);
        Swal.fire('Unable to resume test', 'Please reconnect and try again. Your saved test has not been restarted.', 'error');
      }
    });
  }

  private loadQuestionsForNewSession(): void {
    this._question.getQuestionsOfQuizForTest(this.qid).subscribe(
      (data:any)=>{
        if (!Array.isArray(data) || data.length === 0) {
          Swal.fire('Unable to start test', 'This quiz has no available questions.', 'error');
          return;
        }
        const questionIds = data.map((question: any) => Number(question.quesId));
        this._question.startOrResumeQuiz(Number(this.qid), questionIds).subscribe({
          next: (session) => this.loadSessionQuestions(session),
          error: (error) => {
            console.error('Unable to persist the test session', error);
            Swal.fire('Unable to start test', 'The test could not be saved. Check your connection and try again.', 'error');
          }
        });
      },
      (error)=>{
        console.error(error);
        Swal.fire("Error !!", "Error in loading questions of quiz", 'error');
      }
    );
  }

  private loadSessionQuestions(session: ActiveQuizSession): void {
    this._question.getActiveQuizQuestions(Number(this.qid)).subscribe({
      next: (questions) => {
        this.questions = questions;
        const serverAnswers = session.answers || {};
        const cached = this.readLocalProgress(session.expiresAtEpochMs);
        this.questions.forEach((question: any) => {
          const questionId = Number(question.quesId);
          question.givenAnswer = cached?.[questionId] ?? serverAnswers[questionId] ?? '';
        });
        this.answersDirty = !!cached
          && JSON.stringify(cached) !== JSON.stringify(serverAnswers);
        this.expiresAtEpochMs = session.expiresAtEpochMs;
        this.timer = Math.max(0, Math.ceil((this.expiresAtEpochMs - Date.now()) / 1000));
        this.persistLocalProgress();
        this.startTimer();
      },
      error: (error) => {
        console.error('Unable to load saved test questions', error);
        if (error.status === 410) {
          Swal.fire('Test time expired', 'This test can no longer be resumed because its time limit has passed.', 'warning')
            .then(() => this.router.navigate(['/user-dashboard/0']));
          return;
        }
        if (error.status === 404) {
          Swal.fire('Saved test unavailable', 'The saved session or one of its questions is no longer available. Return to quizzes and start a new test.', 'warning')
            .then(() => this.router.navigate(['/user-dashboard/0']));
          return;
        }
        const status = error.status ? ` (HTTP ${error.status})` : '';
        Swal.fire('Unable to resume test', `The saved questions could not be loaded. Reconnect and reload this page to retry.${status}`, 'error');
      }
    });
  }

  onAnswerChanged(): void {
    this.answersDirty = true;
    this.persistLocalProgress();
  }

  selectAnswer(question: any, answer: string): void {
    question.givenAnswer = answer;
    this.onAnswerChanged();
  }

  private currentAnswers(): { [questionId: number]: string } {
    const answers: { [questionId: number]: string } = {};
    (this.questions || []).forEach((question: any) => {
      if (question.givenAnswer) {
        answers[Number(question.quesId)] = question.givenAnswer;
      }
    });
    return answers;
  }

  private persistLocalProgress(): void {
    if (!this.questions?.length || !this.expiresAtEpochMs || this.testCompleted) {
      return;
    }
    try {
      localStorage.setItem(this.sessionKey, JSON.stringify({
        expiresAtEpochMs: this.expiresAtEpochMs,
        answers: this.currentAnswers()
      }));
    } catch (error) {
      console.error('Unable to cache test answers in this browser', error);
    }
  }

  private readLocalProgress(expiresAtEpochMs: number): { [questionId: number]: string } | null {
    try {
      const saved = localStorage.getItem(this.sessionKey);
      if (!saved) {
        return null;
      }
      const progress = JSON.parse(saved);
      return progress.expiresAtEpochMs === expiresAtEpochMs ? progress.answers : null;
    } catch (error) {
      console.error('Unable to read cached test answers', error);
      return null;
    }
  }

  private saveAnswersToServer(): void {
    if (this.answerSaveInProgress || !this.answersDirty || !this.questions?.length
        || !this.expiresAtEpochMs || this.timer <= 0) {
      return;
    }
    const answers = this.currentAnswers();
    const savedSnapshot = JSON.stringify(answers);
    this.answerSaveInProgress = true;
    this._question.saveActiveQuizAnswers(Number(this.qid), answers).subscribe({
      next: () => {
        this.answerSaveInProgress = false;
        if (JSON.stringify(this.currentAnswers()) === savedSnapshot) {
          this.answersDirty = false;
        }
      },
      error: (error) => {
        this.answerSaveInProgress = false;
        console.warn('Test progress remains cached locally; server sync will retry.', error);
      }
    });
  }

  public preventBackButton(){
    history.pushState(null, "null", window.location.href);
    this.locationSt.onPopState(()=>{
      history.pushState(null, "null", window.location.href);
    });

  }

  // submit quiz
  submitQuiz(){
    Swal.fire({
      title: 'Do you want to submit the quiz?',      
      showCancelButton: true,
      confirmButtonText: 'Submit',      
      icon: 'info',
    }).then((e)=>{
      if(e.isConfirmed){

        this.evalQuiz();        

      }
    });
  }

  startTimer(){
    clearInterval(this.timerInterval);
    clearInterval(this.answerSaveInterval);
    this.answerSaveInterval = window.setInterval(() => this.saveAnswersToServer(), 2000);
    this.timerInterval = window.setInterval(()=>{
      this.timer = Math.max(0, Math.ceil((this.expiresAtEpochMs - Date.now()) / 1000));
      if(this.timer <= 0){
        clearInterval(this.timerInterval);
        this.evalQuiz();
      }
    },1000);
  }

  // get formated timer
  getFormatedTime(){
    let mm = Math.floor(this.timer/60);
    let ss = this.timer - mm * 60;
    return `${mm} min : ${ss} sec`;
  }

  evalQuiz(){
    if (this.evaluationStarted || !this.questions?.length) {
      return;
    }
    this.evaluationStarted = true;
    clearInterval(this.timerInterval);
    clearInterval(this.answerSaveInterval);

    this._question.evalQuiz(this.questions).subscribe(
      (data:any)=>{
        this.testCompleted = true;
        try {
          localStorage.removeItem(this.sessionKey);
        } catch (error) {
          console.error('Unable to clear cached test answers', error);
        }
        this.marksGot = parseFloat(Number(data.marksGot).toFixed(2));
        this.totalMarks = Number(data.totalMarks ?? this.quiz?.maxMarks ?? 0);
        this.correctAnswers = data.correctAnswers;
        this.attempted = data.attemptedQuestions ?? data.attempted;
        this.unattempted = data.unattemptedQuestions ?? Math.max(0, this.questions.length - this.attempted);
        this.wrongAnswers = data.wrongAnswers ?? Math.max(0, this.attempted - this.correctAnswers);
        this.percentage = Number(data.percentage ?? (this.totalMarks > 0 ? this.marksGot * 100 / this.totalMarks : 0));
        const attemptId = data.attemptId == null ? null : Number(data.attemptId);
        const quizId = Number(this.quiz?.qId);
        if (attemptId === null || !Number.isSafeInteger(attemptId) || attemptId <= 0
            || !Number.isSafeInteger(quizId) || quizId <= 0) {
          this.evaluationStarted = false;
          Swal.fire('Feedback required', 'The exam result could not be linked to feedback. Please contact an administrator.', 'error');
          return;
        }

        this.attemptId = attemptId;
        const feedbackDialogData: ExamFeedbackDialogData = {
          attemptId,
          quizId,
          quizTitle: this.quiz?.title || 'Quiz'
        };
        this.dialog.open<ExamFeedbackDialogComponent, ExamFeedbackDialogData>(
          ExamFeedbackDialogComponent,
          {
            data: feedbackDialogData,
            disableClose: true,
            closeOnNavigation: false,
            ariaLabelledBy: 'required-exam-feedback-title'
          }
        ).afterClosed().subscribe(() => {
          this.isSubmit = true;
        });

      },
      (error)=>{
        this.evaluationStarted = false;
        Swal.fire('Unable to submit quiz', 'Please check your connection and submit again.', 'error');
      }
    );
  }

  get quiz(): any {
    return this.questions?.[0]?.quiz;
  }

  get subjectName(): string {
    return this.quiz?.category?.title || 'Subject not available';
  }

  get fullName(): string {
    return [this.user?.firstName, this.user?.lastName].filter(Boolean).join(' ') || this.user?.userName || 'Learner';
  }

  public printPage(){
    this.previousDocumentTitle = document.title;
    document.title = `Quiz Result - ${this.quiz?.title || 'Exam Portal'}`;
    document.body.classList.add('printing-quiz-result');
    window.addEventListener('afterprint', () => {
      document.body.classList.remove('printing-quiz-result');
      document.title = this.previousDocumentTitle;
    }, { once: true });
    window.print();
  }

  ngOnDestroy(): void {
    clearInterval(this.timerInterval);
    clearInterval(this.answerSaveInterval);
    window.removeEventListener('online', this.handleOnline);
    this.persistLocalProgress();
    document.body.classList.remove('printing-quiz-result');
  }

  }

  

