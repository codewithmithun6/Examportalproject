import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { QuestionService } from 'src/app/services/question.service';

import { StartComponent } from './start.component';

describe('StartComponent', () => {
  let component: StartComponent;
  let fixture: ComponentFixture<StartComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [StartComponent]
    });
    fixture = TestBed.createComponent(StartComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows a loading timer before the saved session is loaded', () => {
    expect(component.getFormatedTime()).toBe('Loading...');
  });

  it('changes the selected answer without submitting or navigating', () => {
    component.questions = [{
      quesId: 11,
      content: 'Question',
      option1: 'A',
      option2: 'B',
      option3: 'C',
      option4: 'D',
      givenAnswer: '',
      quiz: {
        qId: 10,
        title: 'Sample quiz',
        maxMarks: '10',
        category: { title: 'Java' }
      }
    }];
    component.timer = 90;
    fixture.detectChanges();

    const radio = fixture.nativeElement.querySelector('input[value="B"]') as HTMLInputElement;
    expect(radio).not.toBeNull();
    const initialUrl = TestBed.inject(Router).url;
    const evaluateQuiz = spyOn(TestBed.inject(QuestionService), 'evalQuiz');

    radio.click();
    fixture.detectChanges();

    expect(component.questions[0].givenAnswer).toBe('B');
    expect(component.isSubmit).toBeFalse();
    expect(TestBed.inject(Router).url).toBe(initialUrl);
    expect(evaluateQuiz).not.toHaveBeenCalled();
  });
});
