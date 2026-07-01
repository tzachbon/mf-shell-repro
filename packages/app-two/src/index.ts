// Async boundary: required so that eager:true shared singletons
// (react, react-dom) initialize correctly under Module Federation.
import('./bootstrap');
