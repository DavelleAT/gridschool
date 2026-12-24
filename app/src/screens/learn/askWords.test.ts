import { ORDER, S } from '../../engine';
import { wordsMatchBoards } from './askQuestions';

wordsMatchBoards(ORDER.filter((t) => t !== S.HIDDEN_SUBSET));
