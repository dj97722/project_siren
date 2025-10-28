import { render, screen, fireEvent } from '@testing-library/react'
import React from 'react'
import App from '../src/App'

it('renders Dashboard and shows Lmax dBV labels', () => {
  render(<App />)
  expect(screen.getByText('대시보드')).toBeInTheDocument()
  expect(screen.getByText(/Lmax/)).toBeInTheDocument()
  expect(screen.getByText(/dBV/)).toBeInTheDocument()
})

it('switches to Alerts and shows cause/workflow columns', () => {
  render(<App />)
  fireEvent.click(screen.getByText('알림'))
  expect(screen.getByText('원인분류')).toBeInTheDocument()
  expect(screen.getByText('조치')).toBeInTheDocument()
})

it('navigates to Report and shows committee PDF/CSV', () => {
  render(<App />)
  fireEvent.click(screen.getByText('리포트'))
  expect(screen.getByText('위원회 CSV')).toBeInTheDocument()
  expect(screen.getByText('위원회 PDF')).toBeInTheDocument()
})
