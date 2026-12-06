import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { QuizService } from 'src/app/services/quiz.service';
import { QuizDetailsData, QuizDetailsDialogComponent } from '../quiz-details-dialog/quiz-details-dialog.component';

@Component({
  selector: 'app-load-quiz',
  templateUrl: './load-quiz.component.html',
  styleUrls: ['./load-quiz.component.css']
})
export class LoadQuizComponent implements OnInit{

  catId:any;
  quizzes:any;
  params: any;
  constructor(
    private _route: ActivatedRoute,
    private _quiz: QuizService,
    private dialog: MatDialog,
    private router: Router
  ){}
  ngOnInit(): void {
    

    this._route.params.subscribe(
      (params)=>{
        // this.catId = this._route.snapshot.params['catId'];
        this.catId = params['catId'];

        // console.log(this.catId);
    if(this.catId==0){
      console.log('Load all quiz');


      this._quiz.getActiveQuizzes().subscribe(
        (data:any)=>{
          this.quizzes = data;
          console.log(this.quizzes);
        },
        (error)=>{
          console.log(error);
          alert('error in loading all quizzes')
        }
      );

    }else{
      console.log('Load specific quiz');
      this._quiz.getActiveQuizzesOfCategory(this.catId).subscribe(
        (data:any)=>{
          this.quizzes = data;
        },
        (error)=>{
          alert('error in loading quiz data');
        }
      );
    }
      }
    );

    
    
    
  }

  viewQuiz(quiz: QuizDetailsData): void {
    this.dialog.open<QuizDetailsDialogComponent, QuizDetailsData, 'start'>(
      QuizDetailsDialogComponent,
      {
        data: quiz,
        ariaLabelledBy: 'quiz-details-title'
      }
    ).afterClosed().subscribe((result) => {
      if (result === 'start') {
        this.router.navigate(['/user-dashboard/instructions', quiz.qId]);
      }
    });
  }

}
